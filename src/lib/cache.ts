import type { Repo } from './github';

export interface CacheEntry {
  data: Repo[];
  fetchedAt: number;
}

const CACHE_KEY = 'repos_cache';

// Minimal KV interface so cache.ts can be tested without a real KV binding.
// The real Cloudflare KVNamespace satisfies this shape.
export interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

export async function readCache(kv: KVLike): Promise<CacheEntry | null> {
  try {
    const raw = await kv.get(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (
      !parsed ||
      !Array.isArray(parsed.data) ||
      typeof parsed.fetchedAt !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function writeCache(kv: KVLike, entry: CacheEntry): Promise<void> {
  await kv.put(CACHE_KEY, JSON.stringify(entry));
}
