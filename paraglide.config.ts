/** Shared Paraglide compiler options for the app and unit tests. */
export const paraglide = {
  project: './project.inlang',
  outdir: './src/i18n/paraglide',
  // Derive locale strictly from the URL so hydration always matches the prerendered language.
  strategy: ['url', 'baseLocale'],
  trailingSlash: 'never',
  emitTsDeclarations: true,
  // Emit deterministic message modules so the dev server, build, and tests write identical files and can run
  // concurrently.
  outputStructure: 'message-modules',
} satisfies import('@inlang/paraglide-js').CompilerOptions
