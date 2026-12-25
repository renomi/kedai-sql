import handler from '@tanstack/react-start/server-entry'

import { paraglideMiddleware } from '@/i18n/paraglide/server'

export default {
  fetch: (request: Request): Promise<Response> => paraglideMiddleware(request, () => handler.fetch(request)),
}
