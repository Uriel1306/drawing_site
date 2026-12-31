import { formatIsraeliMobile, toWhatsAppNumber, type ConfigUpdate, type SiteConfig } from '@shira/shared';
import { readSiteConfig } from '../db/site-config';
import { HttpError } from '../errors';

/** Saves the settings unless someone else did since they were loaded. Existing orders keep their own copy. */
export async function updateConfig(db: D1Database, update: ConfigUpdate, now: number): Promise<SiteConfig> {
  const { pricing } = await readSiteConfig(db);
  const known = pricing.sizes.map((size) => size.id);
  const given = Object.keys(update.prices);
  if (given.length !== known.length || !known.every((id) => Object.hasOwn(update.prices, id))) {
    throw new HttpError(400, 'VALIDATION_FAILED', 'Invalid settings', { prices: 'Must name exactly the existing sizes' });
  }
  const sizes = pricing.sizes.map((size) => ({ ...size, priceIls: update.prices[size.id]! }));

  const { meta } = await db
    .prepare(
      // `updated_at` identifies a version, so it must grow even when two saves share a second.
      `UPDATE site_config SET sizes_json = ?, extra_figure_fee_ils = ?, max_figures_per_image = ?, business_phone = ?,
         business_email = ?, whatsapp_url = ?, turnaround_text = ?, pickup_location = ?, updated_at = max(?, updated_at + 1)
       WHERE id = 1 AND updated_at = ?`,
    )
    .bind(
      JSON.stringify(sizes),
      update.extraFigureFeeIls,
      update.maxFiguresPerImage,
      formatIsraeliMobile(update.phone),
      update.email,
      `https://wa.me/${toWhatsAppNumber(update.phone)}`,
      update.turnaroundText,
      update.pickupLocation,
      now,
      update.expectedUpdatedAt,
    )
    .run();
  if (meta.changes === 0) throw new HttpError(409, 'CONFLICT', 'The settings were changed elsewhere');
  return readSiteConfig(db);
}
