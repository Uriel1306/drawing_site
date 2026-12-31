/** Streams an R2 object with its stored content type plus `headers`, or returns null if it does not exist. */
export async function streamObject(
  storage: R2Bucket,
  key: string,
  headers: Record<string, string>,
): Promise<Response | null> {
  const object = await storage.get(key);
  if (!object) return null;

  return new Response(object.body, {
    headers: {
      'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
      'Content-Length': String(object.size),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox',
      ...headers,
    },
  });
}
