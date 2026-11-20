# @deepseek-ai/dsh-web-search-searxng

SearXNG-backed search provider for the DeepSeek Harness web capability seam (`ctx.web`).

The provider talks to a user-deployed [SearXNG](https://github.com/searxng/searxng) metasearch instance over its JSON API (`GET /search?format=json`). No API key is required.

## Config

| Key | Type | Required | Description |
| --- | --- | --- | --- |
| `baseURL` | string | yes | SearXNG instance base, e.g. `http://192.168.5.33:8080`. `/search` is appended. The provider reports `available()` as `false` until it parses as an absolute URL. |

## Behavior

- `web_search` is served by this provider when the web runtime is configured with `searchProvider: searxng`.
- SearXNG's JSON API accepts no result-count parameter, so `maxResults` is honored locally by keeping the top-ranked prefix; the web seam enforces the bound regardless.
- SearXNG returns no generated answer, so the normalized result omits `content`.
- HTTP redirects fail as `WEB_PROVIDER_ERROR`; aborts surface as `WEB_ABORTED`.
- Result entries without a URL are dropped; `content` maps to `snippet`, `publishedDate` to `publishedAt`.

## Wiring (profile example)

```yaml
- id: web-search-searxng
  name: '@deepseek-ai/dsh-web-search-searxng'
  config:
    baseURL: http://192.168.5.33:8080
- id: web
  config:
    searchProvider: searxng
```
