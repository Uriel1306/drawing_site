import { UPLOAD_GRACE_SECONDS } from '@shira/shared';

const ABANDONED_ORDER_SECONDS = 30 * 24 * 60 * 60;
// An order claiming an upload right at the edge of the window must finish before we delete it.
const CLEANUP_MARGIN_SECONDS = 5 * 60;

// `paid_at` protects orders that were paid and cancelled or refunded later, `payment_issue` those the studio must look at.
const ABANDONED = "payment_status = 'cancelled' AND paid_at IS NULL AND payment_issue IS NULL";

interface PathResult {
  deletedFiles: number;
  failed: boolean;
}

export interface CleanupResult {
  pathA: PathResult;
  pathB: PathResult & { cancelledOrders: number };
}

/**
 * Removes abandoned uploads (path A) and the files of abandoned orders (path B), per docs/ARCHITECTURE.md §4.
 * Only keys tracked in pending_uploads are deleted; the bucket is never listed.
 * Rows go only after R2 succeeds, so a failed run is picked up by the next one.
 */
export async function cleanupOrphans({
  db,
  storage,
  now,
  limit = 1000, // R2 deletes at most 1000 keys per call.
}: {
  db: D1Database;
  storage: R2Bucket;
  now: number;
  limit?: number;
}): Promise<CleanupResult> {
  const result: CleanupResult = {
    pathA: { deletedFiles: 0, failed: false },
    pathB: { cancelledOrders: 0, deletedFiles: 0, failed: false },
  };

  /** Deletes the selected files, then their rows. `guard` rechecks that each row may still go. */
  async function remove(select: D1PreparedStatement, guard: string): Promise<number> {
    const { results } = await select.all<{ object_key: string }>();
    const keys = results.map((row) => row.object_key);
    if (keys.length === 0) return 0;

    await storage.delete(keys);
    // One JSON parameter: D1 allows at most 100 bound parameters per statement.
    await db
      .prepare(`DELETE FROM pending_uploads WHERE object_key IN (SELECT value FROM json_each(?)) AND ${guard}`)
      .bind(JSON.stringify(keys))
      .run();
    return keys.length;
  }

  try {
    result.pathA.deletedFiles = await remove(
      db
        .prepare(
          `SELECT object_key FROM pending_uploads
           WHERE claimed_by_order_id IS NULL AND created_at < ? ORDER BY created_at LIMIT ?`,
        )
        .bind(now - UPLOAD_GRACE_SECONDS - CLEANUP_MARGIN_SECONDS, limit),
      'claimed_by_order_id IS NULL',
    );
  } catch (error) {
    console.error('Cleanup of abandoned uploads failed:', error);
    result.pathA.failed = true;
  }

  try {
    const cutoff = now - ABANDONED_ORDER_SECONDS;
    const { meta } = await db
      .prepare(
        `UPDATE orders SET payment_status = 'cancelled'
         WHERE payment_status = 'pending_payment' AND payment_issue IS NULL AND created_at < ?`,
      )
      .bind(cutoff)
      .run();
    result.pathB.cancelledOrders = meta.changes;

    result.pathB.deletedFiles = await remove(
      db
        .prepare(
          `SELECT object_key FROM pending_uploads
           WHERE claimed_by_order_id IN (SELECT id FROM orders WHERE ${ABANDONED} AND created_at < ?)
           ORDER BY created_at LIMIT ?`,
        )
        .bind(cutoff, limit),
      `claimed_by_order_id IN (SELECT id FROM orders WHERE ${ABANDONED})`,
    );
  } catch (error) {
    console.error('Cleanup of abandoned orders failed:', error);
    result.pathB.failed = true;
  }

  return result;
}
