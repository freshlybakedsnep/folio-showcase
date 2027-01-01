// GitHub API configuration for the portfolio projects view.
//
// Set GITHUB_USERNAME to your GitHub username before deploying.
// Keep per-repo overrides here (order, demo link) — they are merged in
// memory after reading from KV and are never written to KV.

export const GITHUB_TOPIC = 'portfolio-project';

export const GITHUB_USERNAME = 'freshlybakedsnep';

export interface RepoOverride {
  /** Lower numbers appear first. Repos without an order sort by updated_at descending. */
  order?: number;
  /** URL to the live demo for this repo, shown on the project card. */
  demoLink?: string;
}

export const REPO_OVERRIDES: Record<string, RepoOverride> = {};
