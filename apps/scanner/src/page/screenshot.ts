// Section O: the screenshot goes to a Supabase Storage bucket and the report keeps only its path
// (D-009: images in JSONB would bloat the free database).

export type StorageConfig = { url: string; serviceKey: string; bucket: string };

export function storageFromEnv(env = process.env): StorageConfig | null {
  const url = env.SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  return url && serviceKey ? { url, serviceKey, bucket: 'screenshots' } : null;
}

/** Uploads a JPEG and returns its object path inside the bucket. */
export async function uploadScreenshot(
  cfg: StorageConfig,
  hostname: string,
  jpeg: Uint8Array,
): Promise<string> {
  const path = `${hostname}/${Date.now()}.jpg`;
  const res = await fetch(`${cfg.url}/storage/v1/object/${cfg.bucket}/${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${cfg.serviceKey}`, 'content-type': 'image/jpeg' },
    body: new Uint8Array(jpeg), // copy: fetch wants a plain ArrayBuffer-backed view
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`screenshot upload failed: HTTP ${res.status}`);
  return path;
}

/** Bulk-deletes objects from the bucket (Storage API `DELETE /object/<bucket>` with `prefixes`). */
export function removeScreenshots(cfg: StorageConfig) {
  return async (paths: string[]): Promise<void> => {
    const res = await fetch(`${cfg.url}/storage/v1/object/${cfg.bucket}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${cfg.serviceKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ prefixes: paths }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`screenshot delete failed: HTTP ${res.status}`);
  };
}
