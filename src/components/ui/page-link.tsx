import { Link, type LinkComponent } from '@tanstack/react-router'

/**
 * Shared defaults for guide links: match exact path and hash, and suppress the router's `active` class via empty
 * `activeProps` so styles and screen readers rely on `aria-current` instead.
 */
export const LINK_DEFAULTS = { activeOptions: { exact: true, includeHash: true }, activeProps: {} }

/** `activeOptions` for links that stay active across all hashes on a page (e.g. navigation menus). */
export const ANYWHERE_ON_PAGE = { exact: true, includeHash: false }

/**
 * Typed link to a guide route in `src/routes`. Omit the language prefix; the router prepends it.
 */
export const PageLink: LinkComponent<'a'> = (props) => <Link {...LINK_DEFAULTS} {...props} />
