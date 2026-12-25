import { useEffect, useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'kedai-sql:theme'

/**
 * Inline `<head>` script run before first paint to prevent a flash of the wrong theme. Explicit choices are persisted
 * only when they differ from the system preference (otherwise CSS follows the system automatically). Also updates the
 * `color-scheme` meta tag so the unstyled window matches while stylesheets load.
 */
export const themeScript = `try{const t=localStorage.getItem('${KEY}');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;document.querySelector('meta[name=color-scheme]').content=t}}catch{}`

const system = () => matchMedia('(prefers-color-scheme: dark)')
const systemTheme = (): Theme => (system().matches ? 'dark' : 'light')

const listeners = new Set<() => void>()

const changed = () => {
  for (const f of listeners) f()
}

function apply(choice: Theme | null): void {
  if (choice) document.documentElement.dataset.theme = choice
  else delete document.documentElement.dataset.theme

  changed()
}

export function setTheme(theme: Theme): void {
  const choice = theme === systemTheme() ? null : theme

  try {
    if (choice) localStorage.setItem(KEY, choice)
    else localStorage.removeItem(KEY)
  } catch {
    // Storage is blocked, so this choice applies only until the page closes.
  }

  apply(choice)
}

const now = (): Theme => {
  const choice = document.documentElement.dataset.theme

  return choice === 'light' || choice === 'dark' ? choice : systemTheme()
}

function subscribe(f: () => void): () => void {
  const query = system()

  const follow = (e: StorageEvent) => {
    if (e.key === KEY) apply(e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null)
  }

  listeners.add(f)
  query.addEventListener('change', f)
  addEventListener('storage', follow)

  return () => {
    listeners.delete(f)
    query.removeEventListener('change', f)
    removeEventListener('storage', follow)
  }
}

/** Active theme on screen, or `null` during prerendering. */
export const useTheme = (): Theme | null => useSyncExternalStore(subscribe, now, () => null)

/** Browser toolbar colors per theme, matching `--paper` in `tokens.css`. */
export const TOOLBAR: Record<Theme, string> = { light: 'oklch(96.7% 0.022 84)', dark: 'oklch(19.1% 0.017 54)' }

/**
 * Syncs the browser toolbar color to the active theme. Overrides both media-scoped `theme-color` meta tags when an
 * explicit choice is set. Render once at the app root.
 */
export function ToolbarFollowsTheme(): null {
  const theme = useTheme()

  useEffect(() => {
    const hasChoice = 'theme' in document.documentElement.dataset

    for (const tag of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      tag.content = TOOLBAR[hasChoice && theme ? theme : tag.media.includes('dark') ? 'dark' : 'light']
    }
  }, [theme])

  return null
}
