import { devtools as connect, type DevtoolsOptions } from 'zustand/middleware'

/**
 * Enables Redux DevTools in development only; `import.meta.env.DEV` is compiled to `false`
 * in production so this is tree-shaken out.
 */
export const devtools = import.meta.env.DEV ? connect : (((store) => store) as typeof connect)

/** Shared DevTools config grouping stores under one panel with `<store>/<action>` action names. */
export const devtoolsOptions = (store: string): DevtoolsOptions =>
  import.meta.env.DEV
    ? {
        name: 'Kedai SQL',
        store,
        // All store `set` calls pass an explicit action name; anonymous updates only come from `persist` rehydration.
        anonymousActionType: 'loadFromDisk',
        // Strip `actions` from serialized snapshots so time-travel debugging doesn't overwrite action functions with `undefined`.
        serialize: { replacer: (key: string, value: unknown) => (key === 'actions' ? undefined : value) },
      }
    : {}
