# Decisions

## Stack (2027-01-01)
- **Choice:** Astro + `@astrojs/cloudflare`, TypeScript, Vitest, ESLint, plain CSS, Cloudflare Workers + KV + R2.
- **Alternatives:** Next.js, SvelteKit, Remix; Tailwind vs plain CSS; Vercel/Netlify vs Cloudflare.
- **Reason:** Matches AGENTS.md proposed stack. Astro gives SSR on Workers with minimal client JS. Workers + KV + R2 keep the GitHub token server-side and game builds out of git.

## Cache (2027-01-01)
- **Choice:** Cloudflare KV namespace with Stale-While-Revalidate (SWR). Serve stale data immediately; background-refresh via `ctx.waitUntil()` when cache is older than 4 hours. No expiring TTL, so the last good copy survives a GitHub outage.
- **Alternatives:** Committed cache JSON refreshed locally; Durable Objects; Cloudflare Cache API.
- **Reason:** KV is Workers-native, works in `cf dev` locally, survives redeploys, and SWR keeps the page fast even when GitHub is down.

## Deploy tooling (2027-01-01)
- **Choice:** `cf` CLI (installed as dev dependency) instead of `wrangler`. Worker config in `cloudflare.config.ts` using `defineConfig` from `cf/config`; `wrangler.toml` removed.
- **Alternatives:** `wrangler` CLI with `wrangler.toml`.
- **Reason:** `@astrojs/cloudflare` v15 no longer reads Wrangler config files; it requires `cloudflare.config.ts` and the `cf` CLI for local dev and deploy.

## Repo selection (2027-01-01)
- **Choice:** Show public repos that have the `portfolio-project` topic, fetched from the GitHub repos list API (`/users/{username}/repos`) with client-side topic filtering. Optional per-repo overrides (order, demo link) live in `src/lib/config.ts` and are merged in memory — never cached in KV.
- **Alternatives:** Hardcoded allowlist, starred repos, organization list.
- **Reason:** Topic filter lets the user opt repos in/out on GitHub without touching code; overrides give ordering and demo links without KV complexity.

## GitHub data layer (2027-01-01)
- **Choice:** Server-side `getRepos()` in `src/lib/github.ts` using the repos list API with `Link`-header pagination (capped at 10 pages), `Array.isArray` guard on topics before filtering, `GH_TOKEN` from Worker secret (prod) or `.env` (dev). Cache entry `{ data, fetchedAt }` under key `repos_cache`.
- **Alternatives:** GitHub search API (`topic:portfolio-project`).
- **Reason:** The search API doesn't index all repos (returned 0 results even for repos that have the topic), so the repos list API is more reliable. Topics are filtered client-side since the list API doesn't support topic filtering.

## Token handling (2027-01-01)
- **Choice:** `GH_TOKEN` set as a Worker secret via `pnpm cf workers secrets update GH_TOKEN --type secret_text` (never in config files). For local dev, create `.env` from `.env.example` with `GH_TOKEN`, read via `import.meta.env.GH_TOKEN` as a fallback.
- **Alternatives:** Hardcoding the token in config; passing it in the build.
- **Reason:** The token must never reach the browser. Worker secrets keep it server-side in production; the `.env` fallback lets `astro dev` fetch from GitHub without hitting unauthenticated rate limits.

## Domain (2027-01-01)
- **Choice:** workers.dev free subdomain for now; custom domain deferred.
- **Reason:** Avoids DNS setup before the site has content.
