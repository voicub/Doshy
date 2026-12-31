import type { NextConfig } from 'next';
import pkg from './package.json';

// R3F's reconciler logs "synchronously unmount a root" under React Strict Mode double-mounting in dev (harmless, absent in production).
const config: NextConfig = {
  turbopack: {
    root: __dirname,
    // Production browser build only: Phosphor icons ship six drawings each and Doshy uses four, so the loader drops the thin and light ones (about 200 KB of the first load, docs/performance-load.md).
    rules: {
      '*': {
        condition: {
          all: ['production', 'browser', { path: /@phosphor-icons\/react\/dist\/defs\// }],
        },
        loaders: ['./scripts/build/phosphor-weights.loader.cjs'],
      },
    },
  },
  reactStrictMode: false,
  // Measurement only: DOSHY_SOURCEMAPS=1 next build writes the browser source maps that scripts/perf/bundle-report.mjs reads to attribute every output byte to a package or feature (docs/performance-load.md). Off by default.
  productionBrowserSourceMaps: process.env.DOSHY_SOURCEMAPS === '1',
  // The Docker image build (Dockerfile) sets HOUSEY_SKIP_BUILD_TYPECHECK=1: CI (.github/workflows/validate.yml) and `npm run check` already type check the same commit with the native compiler, and the build's own second pass is the longest step of `next build` (docs/performance-load.md). Plain `npm run build` still checks.
  typescript: { ignoreBuildErrors: process.env.HOUSEY_SKIP_BUILD_TYPECHECK === '1' },
  // `next dev` refuses cross-origin requests from other machines: list the LAN addresses you open it from in DOSHY_DEV_ORIGINS (comma separated, e.g. in .env.local).
  allowedDevOrigins: (process.env.DOSHY_DEV_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  // The Docker image sets HOUSEY_STANDALONE=1 to get a small self-contained server; `next dev` is unaffected.
  output: process.env.HOUSEY_STANDALONE ? 'standalone' : undefined,
  // The app version names the offline worker's caches (public/sw.js is a plain file and cannot read package.json): a new version installs a new worker. See docs/offline.md.
  env: { NEXT_PUBLIC_DOSHY_VERSION: pkg.version },
  // Next buffers at most this much of a request body when a proxy file exists (src/proxy.ts) and silently CUTS the rest: with the 10 MB default a backup bigger than that arrived damaged ("not a Doshy backup") and a 15 MB upload stored only 10 MiB. It must cover the biggest upload: a backup bundle (src/app/api/backup/import/route.ts, MAX_BUNDLE_BYTES, 1.5 GB; the database backup of src/app/api/db/backup/route.ts is 756 MiB). The routes enforce their own, smaller limits.
  // `next dev` keeps its compiled routes in memory unless the file system cache is on: Turbopack's garbage collection and memory eviction only work with it. It is the default of Next 16.4 and is written out so a copied workaround or an upgrade cannot turn it off (docs/lifecycle-memory.md: 27 minutes of routes and HMR edits, physical footprint 0.9 GB with it on, 1.7 GB with it off).
  experimental: { proxyClientMaxBodySize: '1536mb', turbopackFileSystemCacheForDev: true },
};
export default config;
