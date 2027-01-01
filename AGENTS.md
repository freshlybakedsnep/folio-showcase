# AGENTS.md

## Project
- Name: folio-showcase
- What it does: portfolio for CS internship applications, later a personal site for dev work and art, on my custom domain.
- MVP (Dev view):
  - Show my projects, with data fetched from GitHub
  - Host and play my web game builds (no itch.io)
- Out of scope: blog, CMS, accounts, contact form

## Architecture rules
- Dev is the default view, on the root domain. GitHub links point there.
- One repo. Keep shared layout and components separate from view-specific ones, so Art can be added without rewriting Dev.
- Fetch GitHub data server-side and cache it. Never expose the token to the browser.
- Show only repos I've chosen. If GitHub fails, serve the last cached data.
- Keep game builds out of git. Serve them from object storage.
- Load a game only after the visitor clicks Play.

## Styling
- Each view has its own layout and stylesheet (DevLayout, ArtLayout). View styles must not leak into each other.
- Both views support light and dark mode. Default to the system setting, with a manual toggle that remembers the choice.
- Define colors, fonts and spacing as CSS variables per view and theme. Components use the variables, not hard-coded colors.
- Apply the saved theme before first paint to avoid a flash.
- Until Art is built, only create the Dev themes.

## Stack (confirmed)
- Language: TypeScript
- Framework: Astro
- Hosting: Cloudflare Workers (deployed with `cf` CLI, not wrangler)
- Game builds: Cloudflare R2 (deferred to Phase 5)
- Database: none for the MVP
- Testing: Vitest
- Package manager: pnpm. Use pnpm only; never create `package-lock.json` or `yarn.lock`. Commit `pnpm-lock.yaml`.
- Node: version in `.nvmrc`

## Configuration
- Worker config: `cloudflare.config.ts` (uses `defineConfig` from `cf/config`; replaces `wrangler.toml`)
- Deploy CLI: `cf` (installed as dev dependency; `wrangler` removed)
- GH_TOKEN: set as a Worker secret via `cf secrets put GH_TOKEN` (never in config files)

## Current state
Phase 2 (Dev layout and theming) deployed and verified on workers.dev.
- `astro.config.mjs`: output server, sessions disabled, `@astrojs/cloudflare` adapter with `imageService: 'compile'`
- `cloudflare.config.ts`: Worker name `folio-showcase`, `GITHUB_CACHE` KV binding, observability enabled
- `src/layouts/DevLayout.astro`: dev-scoped CSS variables, light/dark theme, favicon link
- `src/components/shared/ThemeToggle.astro`: before-first-paint theme application, click cycles light/dark/system, localStorage persistence, system preference listener
- `src/lib/theme.ts` / `src/lib/theme-toggle.ts`: typed theme logic, 16 vitest tests
- `src/pages/index.astro`: Projects stub page
- `docs/decisions.md`: stack, cache, repo selection, domain, deploy tooling decisions
- `pnpm dev` and `pnpm preview` verified working locally

## Next planned work (Phase 3 — awaiting approval)
GitHub data layer: fetch public repos with the "portfolio" topic server-side
using Stale-While-Revalidate (SWR), cache in KV with a fetchedAt timestamp
(no expiring TTL, stale survives outage), optional per-repo overrides (order,
demo link) in config.ts (not cached in KV), no loading state (server-rendered).
Query uses `GITHUB_USERNAME` from config.ts: `user:${GITHUB_USERNAME}+topic:portfolio+is:public`
with User-Agent header.
See Phase 3 plan below.

## Phase 3 plan (detailed)
**Branch:** `feat/github-data-layer` (from `main`) — not created yet, awaiting approval.

### Flow
1. Read KV (`repos_cache`).
2. If cached:
   - Check if `fetchedAt` is older than threshold (1–6 hours).
   - If stale, use `ctx.waitUntil(refreshGitHubCache())` to update KV in the background.
   - Return `mergeWithOverrides(cached.data)`.
3. If cache is completely empty (first run):
   - Fetch from GitHub (`user:${GITHUB_USERNAME}+topic:portfolio+is:public`) with User-Agent header (GitHub API rejects requests without one).
   - If successful: save `{ data, fetchedAt: Date.now() }` to KV, then return `mergeWithOverrides(data)`.
   - If failed: return `[]` (empty array) so the UI gracefully renders an empty state.

### Files
| File | Purpose |
|------|---------|
| `src/lib/config.ts` | `GITHUB_TOPIC = 'portfolio'`, `GITHUB_USERNAME` (set by you), optional per-repo overrides (order, demo link) — not cached in KV |
| `src/lib/cache.ts` | KV read/write helpers for `GITHUB_CACHE`; stores `{ data, fetchedAt }` |
| `src/lib/github.ts` | Server-side `getRepos(ctx)` implementing the SWR flow above |
| `src/lib/github.test.ts` | Vitest tests: cache hit/stale/empty, GitHub success/failure, fallback, SWR background refresh, override merging |
| `src/pages/index.astro` | Calls `getRepos()` server-side, renders repo list + empty/error states (no loading state) |

### Verification (before commit)
`pnpm lint`, `pnpm test`, `pnpm check`, `pnpm build`, `pnpm preview` all pass.

### Notes
- `GH_TOKEN` is set as a Worker secret via `cf secrets put GH_TOKEN` (never in config files).
- `GITHUB_CACHE` KV namespace already bound in `cloudflare.config.ts`.
- `ctx.waitUntil` requires the Cloudflare Workers context from the Astro request.
- Overrides are merged in memory after reading from KV; they are never written to KV.
- Set your actual GitHub username in `src/lib/config.ts` (`GITHUB_USERNAME`) before deploying.

## Commands
Create these scripts during scaffolding and correct this list if they differ.
- Install: `pnpm install`
- Dev server: `pnpm dev`
- Test: `pnpm test`
- Lint and type check: `pnpm lint` and `pnpm check`
- Build: `pnpm build`
- Deploy: `cf deploy` (after `pnpm build`)

## How to work
- Plan first for anything touching several files. List the files and the approach.
- Do one feature or fix at a time. Keep diffs small enough to review.
- Ask when requirements are ambiguous.
- Ask before adding a dependency, changing the database schema or deleting files.
- Don't refactor unrelated code.

## Code standards
- Follow the existing patterns in the repo.
- Use clear names. Comments explain why, not what.
- Validate all external input.
- Handle loading, empty and error states in the UI.

## Definition of done
- Tests for the new behavior pass, along with lint, type check and build.
- Never delete, skip or weaken a test to make it pass.
- Report what you verified and what you couldn't.

## Security
- Keep secrets in `.env`, which is gitignored. Maintain `.env.example`.
- Never log or commit keys, tokens or personal data.

## Git
- Branches: `feat/`, `fix/` or `meta/` followed by a short name
- All commits follow semantic commit conventions, with concise, descriptive messages. One logical change each.
  - `feat:` new features (`feat: show selected GitHub repos`)
  - `fix:` bug fixes (`fix: serve cached repos when GitHub fails`)
  - `refactor:` restructuring without changing behavior (`refactor: extract GitHub fetch logic`)
  - `ux:` interface and usability improvements (`ux: show a loading state before the game starts`)
  - `test:` adding or changing tests (`test: add repo filtering cases`)
  - `docs:` READMEs, code comments, design documents (`docs: explain the game upload steps`)
  - `meta:` maintenance, build config, tooling (`meta: pin Node version in CI`)
- Don't use `chore:`.
- Bad messages: "update code", "fix bug", "changes".
- Don't commit or push unless I ask.

## Planned (not final, do not build yet)
- "Contributed to" section. Keep caching and fallback reusable for it, 
- Art view at art.[domain], with a hidden toggle between the two views.

## Helping me understand
This is a portfolio project, so I need to be able to explain it.
- After each feature, summarize how it works and the main tradeoff.
- Record significant decisions in `docs/decisions.md`: the choice, alternatives and reason.

## Keeping this file current
When a command, convention or structure changes, propose an update here.