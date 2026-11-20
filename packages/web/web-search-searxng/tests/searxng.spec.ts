import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import WebRuntime from '@deepseek-ai/dsh-web'
import { SearxngSearchProvider, SEARXNG_PROVIDER_ID } from '@deepseek-ai/dsh-web-search-searxng'
import * as searxngPlugin from '@deepseek-ai/dsh-web-search-searxng'
import { mapSearxngResponse, mapSearxngResult } from '../src/provider.ts'

const options = { baseURL: 'http://searxng.test:8080' }

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init })
}

/** A SearXNG-shaped response body with the given result entries. */
function searxngBody(entries: unknown[]): unknown {
  return { query: 'probe', number_of_results: entries.length, results: entries }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('searxng result mapping', () => {
  it('maps a full result entry', () => {
    expect(mapSearxngResult({
      url: 'https://a.test',
      title: 'A',
      content: 'snippet text',
      publishedDate: '2026-01-01',
      engine: 'duckduckgo',
      score: 2.5,
    })).toEqual({ url: 'https://a.test', title: 'A', snippet: 'snippet text', publishedAt: '2026-01-01' })
  })

  it('drops a result with no url', () => {
    expect(mapSearxngResult({})).toBeUndefined()
    expect(mapSearxngResult({ title: 'A' })).toBeUndefined()
    expect(mapSearxngResult({ url: '' })).toBeUndefined()
  })

  it('omits null/empty optional fields rather than emitting them', () => {
    expect(mapSearxngResult({ url: 'https://a.test', title: null, content: null, publishedDate: null }))
      .toEqual({ url: 'https://a.test' })
    expect(mapSearxngResult({ url: 'https://a.test', title: '', content: '', publishedDate: '' }))
      .toEqual({ url: 'https://a.test' })
  })

  it('maps a response to a result with no content and filtered sources', () => {
    const result = mapSearxngResponse(searxngBody([
      { url: 'https://a.test', content: 'one' },
      { title: 'uncitable' },
      { url: 'https://c.test', title: 'C', content: 'three' },
    ]) as Parameters<typeof mapSearxngResponse>[0])
    expect(result).toEqual({
      sources: [
        { url: 'https://a.test', snippet: 'one' },
        { url: 'https://c.test', title: 'C', snippet: 'three' },
      ],
      truncated: false,
    })
    expect(result.content).toBeUndefined()
  })

  it('honors a maxResults bound locally and tolerates a missing results array', () => {
    const body = searxngBody([{ url: 'https://a.test' }, { url: 'https://b.test' }, { url: 'https://c.test' }]) as Parameters<typeof mapSearxngResponse>[0]
    expect(mapSearxngResponse(body, 2).sources).toHaveLength(2)
    expect(mapSearxngResponse({} as Parameters<typeof mapSearxngResponse>[0]).sources).toEqual([])
    expect(mapSearxngResponse(searxngBody([]) as Parameters<typeof mapSearxngResponse>[0]).truncated).toBe(false)
  })
})

describe('searxng provider', () => {
  it('is unavailable without a configured base URL', () => {
    expect(new SearxngSearchProvider({ baseURL: '' }).available()).toBe(false)
    expect(new SearxngSearchProvider({ baseURL: 'not a url' }).available()).toBe(false)
    expect(new SearxngSearchProvider(options).available()).toBe(true)
  })

  it('strips a trailing slash and posts the JSON format parameter', async () => {
    const calls: string[] = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input))
      return jsonResponse(searxngBody([{ url: 'https://a.test', title: 'A' }]))
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await new SearxngSearchProvider({ baseURL: 'http://searxng.test:8080/' }).search({ query: 'deepseek harness' })
    expect(calls).toEqual([
      'http://searxng.test:8080/search?q=deepseek+harness&format=json',
    ])
    expect(result).toEqual({
      sources: [{ url: 'https://a.test', title: 'A' }],
      truncated: false,
    })
  })

  it('surfaces a SearXNG JSON error detail as WEB_PROVIDER_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'botdetection' }), {
      status: 403,
      headers: { 'content-type': 'application/json' },
    })))
    await expect(new SearxngSearchProvider(options).search({ query: 'x' }))
      .rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR', message: 'botdetection' })
  })

  it('surfaces a non-JSON error body with the HTTP status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('rate limited', { status: 429 })))
    await expect(new SearxngSearchProvider(options).search({ query: 'x' }))
      .rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR', message: 'SearXNG API error (HTTP 429)' })
  })

  it('maps an aborted fetch to WEB_ABORTED', async () => {
    const abort = new DOMException('Aborted', 'AbortError')
    vi.stubGlobal('fetch', vi.fn(async () => { throw abort }))
    await expect(new SearxngSearchProvider(options).search({ query: 'x' }))
      .rejects.toMatchObject({ code: 'WEB_ABORTED' })
  })

  it('rejects an unparseable success body as WEB_PROVIDER_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>nope</html>', { status: 200 })))
    await expect(new SearxngSearchProvider(options).search({ query: 'x' }))
      .rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR' })
  })

  it('applies maxResults to the mapped sources', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(searxngBody([
      { url: 'https://a.test' },
      { url: 'https://b.test' },
      { url: 'https://c.test' },
    ]))))
    const result = await new SearxngSearchProvider(options).search({ query: 'x', maxResults: 2 })
    expect(result.sources.map(source => source.url)).toEqual(['https://a.test', 'https://b.test'])
  })
})

describe('searxng plugin wiring', () => {
  it('exposes the plugin contract', () => {
    expect(searxngPlugin.name).toBe('web-search-searxng')
    expect(searxngPlugin.inject).toEqual(['web'])
    expect(searxngPlugin.Config).toBeDefined()
    expect(typeof searxngPlugin.apply).toBe('function')
    expect('default' in searxngPlugin).toBe(false)
  })

  it('registers the provider into ctx.web (HMR-safe)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(searxngBody([{ url: 'https://a.test' }]))))
    const ctx = new Context()
    await ctx.plugin(WebRuntime, { searchProvider: SEARXNG_PROVIDER_ID })
    const fiber = await ctx.plugin(searxngPlugin, { baseURL: 'http://searxng.test:8080' })
    await expect(ctx.web.search({ query: 'q' })).resolves.toMatchObject({ truncated: false })
    await fiber.dispose()
    await expect(ctx.web.search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_PROVIDER_CONFIGURED_MISSING' }))
  })

  it('reports WEB_PROVIDER_CONFIGURED_UNAVAILABLE when the base URL is unset', async () => {
    const ctx = new Context()
    await ctx.plugin(WebRuntime, { searchProvider: SEARXNG_PROVIDER_ID })
    await ctx.plugin(searxngPlugin, { baseURL: '' })
    await expect(ctx.web.search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_PROVIDER_CONFIGURED_UNAVAILABLE' }))
  })

  it('survives the real Loader unwrapExports path keeping name/inject/Config', () => {
    // A default export would make `unwrapExports` collapse the namespace and drop `inject: ['web']`.
    // Drive the real Loader path because hand-built namespace mounting cannot expose that failure.
    const loader = Object.create(Loader.prototype) as Loader
    const unwrapped = loader.unwrapExports(searxngPlugin) as Record<string, unknown>
    expect(unwrapped).toBe(searxngPlugin)
    expect(unwrapped.name).toBe('web-search-searxng')
    expect(unwrapped.inject).toEqual(['web'])
    expect(typeof unwrapped.apply).toBe('function')
  })
})
