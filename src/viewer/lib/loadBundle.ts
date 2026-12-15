import type { Bundle } from '../../schema/bundle';

/** Fetch bundle.json relatively, reporting real bytes received (no Content-Length needed). */
export async function loadBundle(onProgress?: (bytes: number) => void): Promise<Bundle> {
  const res = await fetch('bundle.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`bundle.json: HTTP ${res.status}`);
  if (!res.body || !onProgress) return (await res.json()) as Bundle;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(received);
  }
  const all = new Uint8Array(received);
  let off = 0;
  for (const c of chunks) {
    all.set(c, off);
    off += c.length;
  }
  return JSON.parse(new TextDecoder().decode(all)) as Bundle;
}
