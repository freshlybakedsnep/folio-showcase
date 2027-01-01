import {
  GITHUB_TOPIC,
  GITHUB_USERNAME,
  REPO_OVERRIDES,
  type RepoOverride,
} from './config';
import { readCache, writeCache, type KVLike } from './cache';

const STALE_THRESHOLD_MS = 4 * 60 * 60 * 1000; // 4 hours
const GITHUB_API = 'https://api.github.com';
const MAX_PAGES = 10; // safety cap — 10 pages × 100 = 1000 repos max

export interface Repo {
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  homepage: string | null;
  updated_at: string;
}

export interface CachedRepo extends Repo {
  order?: number;
  demoLink?: string;
}

export interface GetReposResult {
  /** The merged and sorted list of repos. Empty when there was an error or none match the topic. */
  repos: CachedRepo[];
  /** True when GitHub failed and there is no cached data to fall back to. */
  error: boolean;
}

interface GitHubRepo {
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  homepage: string | null;
  updated_at: string;
  topics: unknown;
}

/** Parse a GitHub Link header into { next, last, first, prev } URLs. */
function parseLinkHeader(header: string | null): Record<string, string> {
  const links: Record<string, string> = {};
  if (!header) return links;
  for (const part of header.split(',')) {
    const match = part.trim().match(/<([^>]+)>;\s*rel="([^"]+)"/);
    if (match) {
      links[match[2]] = match[1];
    }
  }
  return links;
}

async function fetchPage(
  url: string,
  token: string | undefined,
  fetchFn: typeof fetch = globalThis.fetch
): Promise<{ repos: GitHubRepo[]; nextUrl: string | null }> {
  const headers: Record<string, string> = {
    'User-Agent': 'folio-showcase',
    'Accept': 'application/vnd.github+json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetchFn(url, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API responded ${res.status}: ${res.statusText}`);
  }

  const repos = (await res.json()) as GitHubRepo[];
  const nextUrl = parseLinkHeader(res.headers.get('Link'))['next'] ?? null;

  return { repos, nextUrl };
}

async function fetchFromGitHub(
  token: string | undefined,
  fetchFn: typeof fetch = globalThis.fetch
): Promise<Repo[]> {
  if (!GITHUB_USERNAME) {
    throw new Error('GITHUB_USERNAME is not set in src/lib/config.ts');
  }

  const firstUrl = new URL(`${GITHUB_API}/users/${GITHUB_USERNAME}/repos`);
  firstUrl.searchParams.set('type', 'public');
  firstUrl.searchParams.set('per_page', '100');
  firstUrl.searchParams.set('sort', 'updated');
  firstUrl.searchParams.set('direction', 'desc');

  let url: string | null = firstUrl.toString();
  let pagesFetched = 0;
  const allRepos: GitHubRepo[] = [];

  // Follow pagination (Link header) so we don't miss repos past page 1.
  while (url && pagesFetched < MAX_PAGES) {
    pagesFetched += 1;
    const { repos, nextUrl } = await fetchPage(url, token, fetchFn);
    allRepos.push(...repos);
    url = nextUrl;
  }

  // Filter by topic server-side. GitHub's search API doesn't index all repos,
  // so the repos list endpoint is more reliable. We verify topics is an array
  // before calling .includes() to guard against malformed responses.
  return allRepos
    .filter((repo) => Array.isArray(repo.topics) && repo.topics.includes(GITHUB_TOPIC))
    .map((repo) => ({
      name: repo.name,
      full_name: repo.full_name,
      html_url: repo.html_url,
      description: repo.description,
      homepage: repo.homepage,
      updated_at: repo.updated_at,
    }));
}

export async function getRepos(
  kv?: KVLike,
  ctx?: { waitUntil?: (p: Promise<unknown>) => void },
  opts?: { token?: string; fetchFn?: typeof fetch }
): Promise<GetReposResult> {
  if (kv) {
    const cached = await readCache(kv);

    if (cached) {
      const isStale = Date.now() - cached.fetchedAt > STALE_THRESHOLD_MS;
      if (isStale && ctx?.waitUntil) {
        ctx.waitUntil(refreshGitHubCache(kv, opts?.token, opts?.fetchFn));
      }
      return { repos: mergeWithOverrides(cached.data), error: false };
    }
  }

  try {
    const data = await fetchFromGitHub(opts?.token, opts?.fetchFn);
    if (kv) {
      await writeCache(kv, { data, fetchedAt: Date.now() });
    }
    return { repos: mergeWithOverrides(data), error: false };
  } catch {
    return { repos: [], error: true };
  }
}

async function refreshGitHubCache(
  kv: KVLike,
  token: string | undefined,
  fetchFn?: typeof fetch
): Promise<void> {
  try {
    const data = await fetchFromGitHub(token, fetchFn);
    await writeCache(kv, { data, fetchedAt: Date.now() });
  } catch {
    // Background refresh failed — keep serving stale data until next request.
  }
}

export function mergeWithOverrides(
  repos: Repo[],
  overrides: Record<string, RepoOverride> = REPO_OVERRIDES
): CachedRepo[] {
  return repos
    .map((repo) => {
      const override = overrides[repo.full_name];
      const merged: CachedRepo = { ...repo };
      if (override?.order !== undefined) merged.order = override.order;
      if (override?.demoLink !== undefined) merged.demoLink = override.demoLink;
      return merged;
    })
    .sort((a, b) => {
      if (a.order !== undefined && b.order !== undefined) {
        return a.order - b.order;
      }
      if (a.order !== undefined) return -1;
      if (b.order !== undefined) return 1;
      return b.updated_at.localeCompare(a.updated_at);
    });
}
