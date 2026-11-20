/**
 * SearXNG-backed `WebSearchProvider` plugin. It contributes to the `ctx.web`
 * registry without owning the service. SearXNG instances are user-deployed,
 * so there is no public default endpoint: the provider is only available
 * once a `baseURL` is configured.
 *
 * @module @deepseek-ai/dsh-web-search-searxng
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-web'
import { SearxngSearchProvider, SEARXNG_DEFAULT_BASE_URL } from './provider.ts'

export { SEARXNG_DEFAULT_BASE_URL, SEARXNG_PROVIDER_ID, SearxngSearchProvider } from './provider.ts'
export type { SearxngSearchProviderOptions } from './provider.ts'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'web-search-searxng'

/** The web seam this provider registers into. */
export const inject = ['web']

/** Plugin config (empty base URL → provider unavailable). */
export interface Config {
  /** SearXNG instance base (e.g. `http://192.168.5.33:8080`); `/search` is appended. Empty → provider unavailable. */
  baseURL?: string
}

export const Config = z.object({
  baseURL: z.string(),
})

/** Register the SearXNG search provider with `ctx.web`. */
export function apply(ctx: Context, config: Config): void {
  ctx.web.registerSearchProvider(new SearxngSearchProvider({
    baseURL: config.baseURL ?? SEARXNG_DEFAULT_BASE_URL,
  }))
}
