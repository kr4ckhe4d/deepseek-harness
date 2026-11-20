/**
 * Wire types for the SearXNG JSON API (`GET /search?format=json`). SearXNG
 * versions vary in optional fields, so everything beyond `url` is optional.
 * @module @deepseek-ai/dsh-web-search-searxng/types
 */

/** One SearXNG result entry (a hit from any configured upstream engine). */
export interface SearxngResult {
  /** The result URL. Entries without one cannot be cited and are dropped. */
  readonly url?: string | null
  /** Result title, when the engine provided one (`null` when absent). */
  readonly title?: string | null
  /** Result snippet (SearXNG calls the content excerpt `content`; `null` when absent). */
  readonly content?: string | null
  /** Publication date as SearXNG reports it (ISO-8601 or engine-native; `null` when absent). */
  readonly publishedDate?: string | null
  /** The upstream engine that produced the result (e.g. `google`, `duckduckgo`). */
  readonly engine?: string | null
  /** Per-result score, as reported by the engine. */
  readonly score?: number | null
}

/** The SearXNG JSON search envelope. */
export interface SearxngSearchResponse {
  /** The echoed query. */
  readonly query?: string
  /** One entry per result, in SearXNG's ranked order. */
  readonly results?: readonly SearxngResult[]
  /** Present (or implied by 4xx/5xx) when SearXNG rejects the request. */
  readonly error?: string
}

/** A SearXNG error body, when one parses as JSON. */
export interface SearxngError {
  readonly error?: string
  readonly message?: string
}
