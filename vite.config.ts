import { paraglideVitePlugin } from '@inlang/paraglide-js'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import pages from './generated/pages.json' with { type: 'json' }
import { paraglide } from './paraglide.config.ts'

/** Excludes PGlite's original 6 MB `pglite.data` asset from the worker build; we supply a compressed copy ourselves. */
const dropPlainData = {
  name: 'drop-plain-pglite-data',
  enforce: 'pre' as const,
  transform: {
    filter: { id: /@electric-sql\/pglite\/dist\/.*\.js$/, code: './pglite.data' },
    handler: (code: string) => ({
      code: code.replaceAll('new URL("./pglite.data",import.meta.url)', 'new URL("about:blank")'),
      map: null,
    }),
  },
}

/** Prerender paths from compiled content, plus `/404` and `/id/404` fallbacks served by the host for unknown paths. */
const paths = [...pages.map((page) => page.path), '/404', '/id/404']

export default defineConfig({
  // Resolve path aliases like `@/lib/content` from tsconfig.app.json.
  resolve: { tsconfigPaths: true },
  build: {
    // Converted into `licenses.txt` by scripts/licenses.ts.
    license: { fileName: 'licenses.json' },
    // Prevent Vite from inlining `.woff2` files into CSS so pages don't bundle fonts they don't use.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
  },
  // TanStack Start requests every page from this server; `127.0.0.1` avoids `localhost` trying IPv6 for 250 ms and then
  // IPv4 where nothing listens, which failed builds under load.
  preview: { host: '127.0.0.1' },
  worker: { format: 'es', plugins: () => [dropPlainData] },
  optimizeDeps: { exclude: ['@electric-sql/pglite', '@electric-sql/pglite-pgvector'] },
  plugins: [
    paraglideVitePlugin(paraglide),
    tailwindcss(),
    tanstackStart({
      prerender: {
        enabled: true,
        crawlLinks: false,
        autoStaticPathsDiscovery: false,
        autoSubfolderIndex: false,
        failOnError: true,
      },
      pages: paths.map((path) => ({ path })),
    }),
    react(),
    // Enable React Compiler auto-memoization across components.
    babel({ presets: [reactCompilerPreset()] }),
  ],
})
