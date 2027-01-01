import { afterEach, describe, expect, it, vi } from 'vitest';
import { getRepos, mergeWithOverrides, type Repo } from './github';

vi.mock('./config', () => ({
  GITHUB_TOPIC: 'portfolio',
  GITHUB_USERNAME: 'testuser',
  REPO_OVERRIDES: {},
}));

const baseTime = 1_700_000_000_000; // fixed time for deterministic tests

afterEach(() => {
  vi.useRealTimers();
});

// Minimal KV shim for testing without a real KV binding.
class MapKV {
  private map = new Map<string, string>();
  async get(key: string): Promise<string | null> {
    return this.map.get(key) ?? null;
  }
  async put(key: string, value: string): Promise<void> {
    this.map.set(key, value);
  }
}

const makeCtx = () => {
  const waits: Promise<unknown>[] = [];
  return {
    waitUntil: (p: Promise<unknown>) => waits.push(p),
    waits,
  };
};

const makeGitHubRepo = (overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> => ({
  name: 'repo',
  full_name: 'user/repo',
  html_url: 'https://github.com/user/repo',
  description: 'A repo',
  homepage: null,
  updated_at: '2026-01-01T00:00:00Z',
  topics: ['portfolio'],
  ...overrides,
});

const makeRepo = (overrides: Partial<Repo> = {}): Repo => ({
  name: 'repo',
  full_name: 'user/repo',
  html_url: 'https://github.com/user/repo',
  description: 'A repo',
  homepage: null,
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

/** Create a mock fetch that returns a fixed response (with optional Link header). */
const mockFetch = (
  response: {
    ok: boolean;
    status: number;
    statusText: string;
    json: unknown;
    headers?: Record<string, string | undefined>;
  }
): typeof fetch => {
  const fn = vi.fn();
  fn.mockResolvedValue({
    ...response,
    headers: {
      get: (key: string) => response.headers?.[key] ?? null,
      ...(response.headers ?? {}),
    },
    json: async () => response.json,
  });
  return fn as unknown as typeof fetch;
};

/** Create a mock fetch that returns a different response on each call (for pagination). */
const mockFetchPages = (
  pages: {
    ok: boolean;
    status: number;
    statusText: string;
    json: unknown;
    headers?: Record<string, string | undefined>;
  }[]
): typeof fetch => {
  const fn = vi.fn();
  let callIndex = 0;
  fn.mockImplementation(async () => {
    const page = pages[callIndex++] ?? pages[pages.length - 1];
    return {
      ...page,
      headers: {
        get: (key: string) => page.headers?.[key] ?? null,
        ...(page.headers ?? {}),
      },
      json: async () => page.json,
    };
  });
  return fn as unknown as typeof fetch;
};

describe('mergeWithOverrides', () => {
  it('sorts by updated_at descending when no overrides', () => {
    const repos: Repo[] = [
      { ...makeRepo(), name: 'a', full_name: 'user/a', updated_at: '2026-01-01T00:00:00Z' },
      { ...makeRepo(), name: 'b', full_name: 'user/b', updated_at: '2026-01-02T00:00:00Z' },
    ];
    const merged = mergeWithOverrides(repos);
    expect(merged[0].name).toBe('b');
    expect(merged[1].name).toBe('a');
  });

  it('applies order override and sorts overridden repos first', () => {
    const repos: Repo[] = [
      { ...makeRepo(), name: 'a', full_name: 'user/a', updated_at: '2026-01-01T00:00:00Z' },
      { ...makeRepo(), name: 'b', full_name: 'user/b', updated_at: '2026-01-02T00:00:00Z' },
    ];
    const merged = mergeWithOverrides(repos, { 'user/b': { order: 1 } });
    expect(merged[0].name).toBe('b');
    expect(merged[0].order).toBe(1);
    expect(merged[1].name).toBe('a');
  });

  it('applies demoLink override', () => {
    const repos: Repo[] = [{ ...makeRepo(), name: 'a', full_name: 'user/a' }];
    const merged = mergeWithOverrides(repos, {
      'user/a': { demoLink: 'https://demo.example.com' },
    });
    expect(merged[0].demoLink).toBe('https://demo.example.com');
  });

  it('does not mutate the default REPO_OVERRIDES', () => {
    const repos: Repo[] = [{ ...makeRepo(), name: 'a', full_name: 'user/a' }];
    mergeWithOverrides(repos, { 'user/a': { order: 5 } });
    const mergedAgain = mergeWithOverrides(repos);
    expect(mergedAgain[0].order).toBeUndefined();
  });
});

describe('getRepos', () => {
  it('returns cached data immediately and refreshes in background when stale', async () => {
    const kv = new MapKV();
    const ctx = makeCtx();
    const fetchMock = mockFetch({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: [makeGitHubRepo({ name: 'fresh-from-api', full_name: 'user/fresh-from-api' })],
    });

    await kv.put(
      'repos_cache',
      JSON.stringify({
        data: [{ ...makeRepo(), name: 'stale', full_name: 'user/stale' }],
        fetchedAt: baseTime - 5 * 60 * 60 * 1000, // 5 hours ago
      })
    );

    vi.setSystemTime(new Date(baseTime));

    const result = await getRepos(kv, ctx, { fetchFn: fetchMock });

    // Returns cached (stale) data immediately
    expect(result.repos[0].name).toBe('stale');
    expect(result.error).toBe(false);
    // Kicks off background refresh
    expect(ctx.waits.length).toBe(1);
    await ctx.waits[0];
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns cached data without refreshing when fresh', async () => {
    const kv = new MapKV();
    const ctx = makeCtx();
    const fetchMock = vi.fn();

    await kv.put(
      'repos_cache',
      JSON.stringify({
        data: [{ ...makeRepo(), name: 'fresh' }],
        fetchedAt: baseTime - 1 * 60 * 60 * 1000, // 1 hour ago
      })
    );

    vi.setSystemTime(new Date(baseTime));

    const result = await getRepos(kv, ctx, { fetchFn: fetchMock as typeof fetch });

    expect(result.repos[0].name).toBe('fresh');
    expect(result.error).toBe(false);
    expect(ctx.waits.length).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fetches from GitHub and caches on first run (empty cache)', async () => {
    const kv = new MapKV();
    const ctx = makeCtx();
    const fetchMock = mockFetch({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: [makeGitHubRepo({ name: 'new', full_name: 'user/new' })],
    });

    vi.setSystemTime(new Date(baseTime));

    const result = await getRepos(kv, ctx, { fetchFn: fetchMock });

    expect(result.repos[0].name).toBe('new');
    expect(result.error).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const callUrl = String((fetchMock as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0]);
    expect(decodeURIComponent(callUrl)).toContain('users/testuser/repos');

    // Verify it was written to KV
    const cached = await kv.get('repos_cache');
    expect(cached).not.toBeNull();
    const parsed = JSON.parse(cached!);
    expect(parsed.fetchedAt).toBe(baseTime);
  });

  it('follows pagination Link header to fetch all pages', async () => {
    const kv = new MapKV();
    const ctx = makeCtx();
    const fetchMock = mockFetchPages([
      {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: [makeGitHubRepo({ name: 'page1-repo', full_name: 'user/page1-repo' })],
        headers: {
          Link: '<https://api.github.com/users/testuser/repos?page=2>; rel="next"',
        },
      },
      {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: [makeGitHubRepo({ name: 'page2-repo', full_name: 'user/page2-repo' })],
        headers: {},
      },
    ]);

    vi.setSystemTime(new Date(baseTime));

    const result = await getRepos(kv, ctx, { fetchFn: fetchMock });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.repos.map((r) => r.name)).toEqual(['page1-repo', 'page2-repo']);
    expect(result.error).toBe(false);
  });

  it('stops paginating when MAX_PAGES is reached', async () => {
    const kv = new MapKV();
    const ctx = makeCtx();

    // Every page returns a next Link, but we cap at MAX_PAGES (10).
    const pages = Array.from({ length: 15 }, (_, i) => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: [makeGitHubRepo({ name: `page-${i + 1}`, full_name: `user/page-${i + 1}` })],
      headers: i < 14
        ? { Link: `<https://api.github.com/users/testuser/repos?page=${i + 2}>; rel="next"` }
        : {},
    }));
    const fetchMock = mockFetchPages(pages);

    vi.setSystemTime(new Date(baseTime));

    const result = await getRepos(kv, ctx, { fetchFn: fetchMock });

    expect(fetchMock).toHaveBeenCalledTimes(10); // MAX_PAGES cap
    expect(result.repos).toHaveLength(10);
    expect(result.error).toBe(false);
  });

  it('filters out repos without the portfolio topic', async () => {
    const kv = new MapKV();
    const fetchMock = mockFetch({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: [
        makeGitHubRepo({ name: 'with-topic', full_name: 'user/with-topic', topics: ['portfolio'] }),
        makeGitHubRepo({ name: 'without-topic', full_name: 'user/without-topic', topics: ['other'] }),
      ],
    });

    vi.setSystemTime(new Date(baseTime));

    const result = await getRepos(kv, undefined, { fetchFn: fetchMock });

    expect(result.repos).toHaveLength(1);
    expect(result.repos[0].name).toBe('with-topic');
    expect(result.error).toBe(false);
  });

  it('returns empty repos without error when GitHub succeeds but no repos match the topic', async () => {
    const kv = new MapKV();
    const fetchMock = mockFetch({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: [
        makeGitHubRepo({ name: 'other-topic', full_name: 'user/other-topic', topics: ['other'] }),
        makeGitHubRepo({ name: 'no-topics', full_name: 'user/no-topics', topics: [] }),
      ],
    });

    vi.setSystemTime(new Date(baseTime));

    const result = await getRepos(kv, undefined, { fetchFn: fetchMock });

    expect(result.repos).toHaveLength(0);
    expect(result.error).toBe(false);
    // Cache was still written with the empty (filtered) result
    const cached = await kv.get('repos_cache');
    expect(cached).not.toBeNull();
    const parsed = JSON.parse(cached!);
    expect(parsed.data).toHaveLength(0);
    expect(parsed.fetchedAt).toBe(baseTime);
  });

  it('filters out repos where topics is not an array', async () => {
    const kv = new MapKV();
    const fetchMock = mockFetch({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: [
        makeGitHubRepo({ name: 'valid-topic', full_name: 'user/valid-topic', topics: ['portfolio'] }),
        makeGitHubRepo({ name: 'null-topics', full_name: 'user/null-topics', topics: null }),
        makeGitHubRepo({ name: 'string-topics', full_name: 'user/string-topics', topics: 'portfolio' }),
        makeGitHubRepo({ name: 'number-topics', full_name: 'user/number-topics', topics: 123 }),
      ],
    });

    vi.setSystemTime(new Date(baseTime));

    const result = await getRepos(kv, undefined, { fetchFn: fetchMock });

    expect(result.repos).toHaveLength(1);
    expect(result.repos[0].name).toBe('valid-topic');
    expect(result.error).toBe(false);
  });

  it('includes User-Agent header required by GitHub API', async () => {
    const kv = new MapKV();
    const fetchMock = mockFetch({ ok: true, status: 200, statusText: 'OK', json: [] });

    vi.setSystemTime(new Date(baseTime));

    await getRepos(kv, undefined, { fetchFn: fetchMock });

    const init = (fetchMock as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][1] as
      | { headers?: Record<string, string> }
      | undefined;
    expect(init?.headers?.['User-Agent']).toBe('folio-showcase');
  });

  it('includes Authorization header when token is provided', async () => {
    const kv = new MapKV();
    const fetchMock = mockFetch({ ok: true, status: 200, statusText: 'OK', json: [] });

    vi.setSystemTime(new Date(baseTime));

    await getRepos(kv, undefined, { token: 'ghs_secret', fetchFn: fetchMock });

    const init = (fetchMock as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][1] as
      | { headers?: Record<string, string> }
      | undefined;
    expect(init?.headers?.['Authorization']).toBe('Bearer ghs_secret');
  });

  it('returns empty array when GitHub fails on first run', async () => {
    const kv = new MapKV();
    const fetchMock = vi.fn().mockRejectedValue(new Error('network down'));

    const result = await getRepos(kv, undefined, { fetchFn: fetchMock as typeof fetch });

    expect(result.repos).toEqual([]);
    expect(result.error).toBe(true);
  });

  it('returns empty array when GitHub returns non-OK response', async () => {
    const kv = new MapKV();
    const fetchMock = mockFetch({ ok: false, status: 404, statusText: 'Not Found', json: {} });

    vi.setSystemTime(new Date(baseTime));

    const result = await getRepos(kv, undefined, { fetchFn: fetchMock });

    expect(result.repos).toEqual([]);
    expect(result.error).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fetches directly without KV when kv is undefined (dev mode)', async () => {
    const fetchMock = mockFetch({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: [makeGitHubRepo({ name: 'dev-mode', full_name: 'user/dev-mode' })],
    });

    vi.setSystemTime(new Date(baseTime));

    const result = await getRepos(undefined, undefined, { fetchFn: fetchMock });

    expect(result.repos[0].name).toBe('dev-mode');
    expect(result.error).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
