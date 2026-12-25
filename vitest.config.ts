import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { defineConfig } from 'vitest/config'

import { paraglide } from './paraglide.config.ts'

export default defineConfig({
  // Resolve path aliases like `@/lib/content` from tsconfig.app.json and tsconfig.tests.json.
  resolve: { tsconfigPaths: true },
  plugins: [paraglideVitePlugin(paraglide)],
  test: {
    include: ['{content,engine,scripts,src}/**/*.test.ts'],
    // Allow headroom for ~1s Postgres startups and files grading many drills.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      // Scope coverage to unit-testable modules (see AGENTS.md). Remaining client code needs a page or worker, or is
      // covered by browser tests that this report can't see and would report as uncovered. Add new unit-tested files
      // here.
      include: [
        'engine/{assert,core,grade,highlight,sql}.ts',
        'src/features/**/{filter,follow,prefers-indonesian,round,shape,verdict}.ts',
        'src/lib/progress/{rules,schedule}.ts',
        'src/stores/{drafts,progress,storage}.ts',
      ],
      reporter: ['text', 'html'],
      // Set a few points below current coverage (97% lines, 91% branches) so browser-only lines don't block builds while
      // substantial untested code fails.
      thresholds: { lines: 90, branches: 85 },
    },
  },
})
