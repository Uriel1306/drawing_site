type Operation = 'put' | 'delete' | 'head';

interface StoredObject {
  bytes: Uint8Array<ArrayBuffer>;
  httpMetadata: { contentType?: string };
}

/** In-memory R2. `failNext` makes the next call of that operation throw. */
export function createTestR2() {
  const objects = new Map<string, StoredObject>();
  const failures = new Set<Operation>();
  const reads: string[] = [];

  const maybeFail = (operation: Operation) => {
    if (failures.delete(operation)) throw new Error(`R2 ${operation} failed`);
  };

  const bucket = {
    async put(key: string, value: Blob | string, options?: { httpMetadata?: StoredObject['httpMetadata'] }) {
      maybeFail('put');
      const bytes = new Uint8Array(await new Blob([value]).arrayBuffer());
      objects.set(key, { bytes, httpMetadata: options?.httpMetadata ?? {} });
    },
    async get(key: string) {
      reads.push(key);
      const object = objects.get(key);
      if (!object) return null;
      const blob = new Blob([object.bytes]);
      return {
        body: blob.stream(),
        size: object.bytes.length,
        httpMetadata: object.httpMetadata,
        arrayBuffer: () => blob.arrayBuffer(),
        text: () => blob.text(),
      };
    },
    async head(key: string) {
      maybeFail('head');
      return objects.has(key) ? { key } : null;
    },
    async delete(keys: string | string[]) {
      maybeFail('delete');
      const list = Array.isArray(keys) ? keys : [keys];
      if (list.length > 1000) throw new Error('R2 delete accepts at most 1000 keys');
      for (const key of list) objects.delete(key);
    },
  };

  return {
    bucket: bucket as unknown as R2Bucket,
    objects,
    reads,
    failNext: (operation: Operation) => void failures.add(operation),
  };
}
