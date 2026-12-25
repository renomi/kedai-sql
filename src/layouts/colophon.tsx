import { Icon } from '@/components/ui/icon'
import { Tipped } from '@/components/ui/tip'
import { m } from '@/i18n/paraglide/messages'

const linkClass = 'text-bean underline-offset-3 hover:underline'

/**
 * Full-width colophon at the foot of the main column. Each middle dot uses a non-breaking space so lines never wrap
 * onto a leading `·` on narrow phones.
 */
export function Colophon() {
  return (
    <footer className="border-t-2 border-dashed border-hair px-[clamp(1rem,4vw,2.5rem)] py-5 text-center text-sm leading-relaxed text-soft print:hidden">
      <p className="flex flex-wrap items-center justify-center gap-x-1">
        <span className="whitespace-nowrap">
          © 2026 <strong className="font-semibold text-ink">Kedai SQL</strong>
          {'\u00a0·'}
        </span>
        <span className="whitespace-nowrap">
          {m.shell_colophon_by()}{' '}
          <a href="https://dhanarenomi.pages.dev" target="_blank" rel="noopener noreferrer" className={linkClass}>
            dhanarenomi
          </a>
          {'\u00a0·'}
        </span>
        <Tipped
          tip="GitHub"
          render={
            <a
              href="https://github.com/renomi/kedai-sql"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
            />
          }
          className="-m-1 inline-flex items-center rounded-sm p-1 text-bean transition-colors hover:text-ink"
        >
          <Icon name="github" className="size-4" />
        </Tipped>
      </p>
    </footer>
  )
}
