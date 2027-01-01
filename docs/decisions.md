# Decisions

## Stack (2027-01-01)
- **Choice:** Astro + `@astrojs/cloudflare`, TypeScript, Vitest, ESLint, plain CSS, Cloudflare Workers + KV + R2.
- **Alternatives:** Next.js, SvelteKit, Remix; Tailwind vs plain CSS; Vercel/Netlify vs Cloudflare.
- **Reason:** Matches AGENTS.md proposed stack. Astro gives SSR on Workers with minimal client JS. Workers + KV + R2 keep the GitHub token server-side and game builds out of git.

## Cache (2027-01-01)
- **Choice:** Cloudflare KV namespace, refreshed every few minutes, last good copy kept when GitHub fails.
- **Alternatives:** Committed cache JSON refreshed locally; Durable Objects; Cloudflare Cache API.
- **Reason:** KV is Workers-native, works in `cf dev` locally, and survives redeploys.

## Deploy tooling (2027-01-01)
- **Choice:** `cf` CLI (installed as dev dependency) instead of `wrangler`. Worker config in `cloudflare.config.ts` using `defineConfig` from `cf/config`; `wrangler.toml` removed.
- **Alternatives:** `wrangler` CLI with `wrangler.toml`.
- **Reason:** `@astrojs/cloudflare` v15 no longer reads Wrangler config files; it requires `cloudflare.config.ts` and the `cf` CLI for local dev and deploy.

## Repo selection (2027-01-01)
- **Choice:** Hardcoded allowlist in `src/lib/config.ts`.
- **Alternatives:** GitHub topic filter, starred repos, organization list.
- **Reason:** Simplest; user explicitly chooses which repos appear.

## Domain (2027-01-01)
- **Choice:** workers.dev free subdomain for now; custom domain deferred.
- **Reason:** Avoids DNS setup before the site has content.
