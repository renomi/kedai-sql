import { m } from '@/i18n/paraglide/messages'
import { isGone } from '@engine/client'

/**
 * Handles chunk load failures caused by a newer deployment replacing hashed assets on the server.
 * All full-page reloads live here because reloading can discard unsaved reader work.
 */

/**
 * Checks whether this tab is running an outdated bundle. Since this module lives in the main entry
 * script—whose filename changes whenever any chunk changes—`isGone` detects a newer release.
 * Returns `false` when offline so a reload doesn't replace the guide with a browser network error.
 */
const isOutdated = (): Promise<boolean> => isGone(import.meta.url)

/**
 * Silently reloads an outdated page when `isSafe()` confirms nothing will be lost.
 * Re-checks `isSafe()` after `isOutdated()` resolves in case the reader made changes while waiting.
 */
export async function reloadIfOutdated(isSafe: () => boolean): Promise<void> {
  if ((await isOutdated()) && isSafe() && !hasReloaded()) location.reload()
}

/**
 * Reloads an outdated page after a failed chunk load on click, prompting unless `isSafe()` is true.
 * Returns `false` when the bundle is still current (indicating a transient network failure worth retrying).
 */
export async function reloadAfterClick(isSafe = () => false): Promise<boolean> {
  if (!(await isOutdated())) return false
  if (isSafe() || confirm(m.site_outdated())) location.reload()

  return true
}

/**
 * Prevents infinite reload loops if a cached HTML document keeps serving the same entry script.
 * Allows at most one reload per entry script URL in this tab.
 */
function hasReloaded(): boolean {
  const key = `kedai-sql:reloaded:${import.meta.url}`

  try {
    if (sessionStorage.getItem(key)) return true

    sessionStorage.setItem(key, 'yes')

    return false
  } catch {
    // Bail out if sessionStorage is unavailable so we cannot trigger a second reload.
    return true
  }
}
