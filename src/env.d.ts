/// <reference types="astro/client" />

declare module 'cloudflare:workers' {
  interface KVLike {
    get(key: string): Promise<string | null>;
    put(key: string, value: string): Promise<void>;
  }

  export interface Env {
    GITHUB_CACHE: KVLike;
    GH_TOKEN?: string;
  }

  export const env: Env;
}
