/** Moves focus to a non-interactive element (e.g. a heading) so subsequent Tab navigation starts there. */
export function focusOn(place: Element | null, options?: FocusOptions): void {
  if (!(place instanceof HTMLElement)) return
  if (!place.matches('a, button, input, textarea, summary, [tabindex]')) place.tabIndex = -1

  place.focus(options)
}

/**
 * Attach to click handlers that open a dialog. Safari does not focus buttons on click,
 * so focus would otherwise be lost when the dialog closes.
 */
export const takeFocus = ({ currentTarget }: { currentTarget: HTMLElement }): void => currentTarget.focus()

/**
 * Target element for moving focus to the top of the page. Avoids focusing `main` directly
 * because Chrome and Edge restart Tab order from the top of a focusable container on any click inside it.
 */
export const titleOfPage = (): Element | null => document.querySelector('main h1')

/**
 * Ref callback for dynamically revealed elements triggered by reader action.
 * Moves focus to the element so keyboard and screen-reader navigation continue there even if the trigger unmounts.
 */
export function focusHere(node: HTMLElement | null): void {
  node?.focus({ preventScroll: true })
  node?.scrollIntoView({ block: 'nearest' })
}
