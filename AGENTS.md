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
- GH_TOKEN: set as a Worker secret via `pnpm cf workers secrets update GH_TOKEN --type secret_text` (never in config files). Read at runtime via `import { env } from 'cloudflare:workers'` in `src/pages/index.astro` — never inlined from `.env` into build output. For local dev, create `.dev.vars` from `.env.example` with `GH_TOKEN` (read by `cf dev` / `astro dev` at runtime).

## Current state
Phase 3 (GitHub data layer) merged into main, verified locally.
- `astro.config.mjs`: output server, sessions disabled, `@astrojs/cloudflare` adapter with `imageService: 'compile'`
- `cloudflare.config.ts`: Worker name `folio-showcase`, `GITHUB_CACHE` KV binding, `GH_TOKEN` secret binding, observability enabled
- `src/layouts/DevLayout.astro`: dev-scoped CSS variables, light/dark theme, favicon link
- `src/components/shared/ThemeToggle.astro`: before-first-paint theme application, click cycles light/dark/system, localStorage persistence, system preference listener
- `src/lib/theme.ts` / `src/lib/theme-toggle.ts`: typed theme logic, 16 vitest tests
- `src/lib/config.ts`: `GITHUB_TOPIC`, `GITHUB_USERNAME`, `REPO_OVERRIDES` (order, demo link) — overrides not cached in KV
- `src/lib/cache.ts` — KV read/write helpers for `GITHUB_CACHE`; stores `{ data, fetchedAt }`
- `src/lib/github.ts` — Server-side `getRepos(kv, ctx, opts)`: Stale-While-Revalidate (SWR) with KV cache, repos list API pagination via `Link` headers, client-side topic filtering with `Array.isArray` guard, `GH_TOKEN` from Worker secret (prod) or `.dev.vars` (dev), no expiring TTL (stale survives outage), 17 vitest tests
- `src/lib/github.test.ts` — 17 tests covering SWR, pagination, topic filtering, malformed topics, auth headers, dev mode fallback, error vs empty distinction
- `src/env.d.ts` — Type declaration for `cloudflare:workers` virtual module (`env.GITHUB_CACHE`, `env.GH_TOKEN`)
- `src/pages/index.astro` — Server-rendered Projects page: calls `getRepos()` with KV + token, renders repo list or empty state (no loading state)
- `.env.example` — Local dev template for `GH_TOKEN`
- `docs/decisions.md`: stack, cache, repo selection, domain, deploy tooling decisions
- `pnpm dev` and `pnpm preview` verified working locally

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