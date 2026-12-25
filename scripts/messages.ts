import { compile } from '@inlang/paraglide-js'

import { paraglide } from '../paraglide.config.ts'

/** Compiles Paraglide message modules for typechecking (Vite and Vitest handle this automatically). */
await compile(paraglide)
