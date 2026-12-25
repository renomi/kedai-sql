import { PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'

export const AllPractice = () => (
  <p>
    <PageLink to="/practice">{m.practice_all()}</PageLink>
  </p>
)
