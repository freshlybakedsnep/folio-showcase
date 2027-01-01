import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'folio-showcase',
    compatibilityDate: '2026-12-31',
    env: {
      GITHUB_CACHE: bindings.kv({ id: 'bfb16c67c831488a863fa558eda40a91' }),
      GH_TOKEN: bindings.secret(),
    },
    observability: {
      enabled: true,
    },
  },
});
