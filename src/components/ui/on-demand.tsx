import { type ComponentType, lazy, Suspense } from 'react'

import { useIsMounted } from '@/lib/platform'

/**
 * Creates a deferred component (e.g. a dialog few readers open) and a loader function. Renders nothing until loaded and
 * stays out of prerendered HTML.
 *
 * Because `lazy` caches failed imports permanently, the underlying promise only resolves once `importComponent()`
 * succeeds so subsequent calls can retry.
 */
export function onDemand<Props extends object>(
  importComponent: () => Promise<ComponentType<Props>>,
): [component: ComponentType<Props>, load: () => Promise<void>] {
  const { promise, resolve } = Promise.withResolvers<{ default: ComponentType<Props> }>()
  const Loaded: ComponentType<Props> = lazy(() => promise)

  function OnDemand(props: Props) {
    const isMounted = useIsMounted()

    return (
      isMounted && (
        <Suspense>
          <Loaded {...props} />
        </Suspense>
      )
    )
  }

  return [OnDemand, async () => resolve({ default: await importComponent() })]
}
