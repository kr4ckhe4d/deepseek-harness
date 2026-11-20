---
description: "The SearXNG-backed search provider for ctx.web: how deployments mount web search from a self-hosted SearXNG instance through its keyless JSON search API."
kind: "package-reference"
---

# @deepseek-ai/dsh-web-search-searxng

English | [中文](README.zh.md)

## Summary

With `dsh-web-search-searxng`, the harness searches the web through a self-hosted [SearXNG](https://github.com/searxng/searxng) metasearch instance over its JSON API (`GET /search?format=json`), with no API key. Choose it when a deployment runs its own SearXNG instance and wants search that costs no model turn and no per-search fee. SearXNG instances are user-deployed, so the provider has no default endpoint and stays unavailable until a deployment sets `baseURL`.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Mount the provider in a composition that already loads the web service; it registers as the `searxng` search provider, and `ctx.web.search()` resolves it through the web service's [provider selection](../web/README.md#provider-selection), or a deployment pins it with `searchProvider: searxng`.

### Minimal configuration

The base bundle ships the provider row with an empty `baseURL`; a deployment points it at its instance.

```yaml
- id: web-search-searxng
  name: '@deepseek-ai/dsh-web-search-searxng'
  config:
    baseURL: http://searxng.internal:8080
- id: web
  config:
    searchProvider: searxng
```

| Field | Default | Meaning |
|---|---|---|
| `baseURL` | empty | SearXNG instance base; `/search` is appended after one trailing slash is stripped. The provider reports itself unavailable until the value parses as an absolute URL |

The SearXNG instance must enable the `json` output format in its `search.formats` setting; an instance without it answers with an HTTP error.

### What a search returns

Each SearXNG result with a URL becomes one source: `url` and `title` directly, `content` as `snippet`, and `publishedDate` as `publishedAt`; blank optional fields are omitted and results without a URL are dropped. `content` of the search result is always omitted because SearXNG generates no answer. SearXNG's JSON API accepts no result-count parameter, so the provider keeps the top-ranked prefix up to `maxResults` and the web service enforces the bound again.

### Failures and recovery

Failures throw `WebError`: caller cancellation, including an abort while reading a response body, is `WEB_ABORTED`; transport failures, HTTP error statuses, and unparseable response bodies are `WEB_PROVIDER_ERROR`. An HTTP error reports the `error` or `message` field of a JSON error body when present, otherwise the status. HTTP redirects are rejected.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

This section explains how the provider is built; the observable behavior is fully covered in [Use this package](#use-this-package).

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Config schema and provider registration with `ctx.web` |
| [`src/provider.ts`](src/provider.ts) | The `SearxngSearchProvider`: request dispatch, error mapping, and result normalization |
| [`src/types.ts`](src/types.ts) | SearXNG JSON wire types |

### Request flow

A search sends `GET <baseURL>/search?q=<query>&format=json` with `accept: application/json` and redirects disabled, then maps `results[]` to normalized sources in SearXNG's ranking order. Availability is a local check that `baseURL` parses as an absolute URL; it sends no request to the instance.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

Read these pages when the package-level contract is not enough.

- [Web subsystem](../../../docs/subsystems/web.md) — the search request and result vocabulary and error codes.
- [Web package map](../README.md) — the web package family and each role.
- [dsh-web](../web/README.md) — the web service this provider registers into.
- [dsh-tool-web](../tool-web/README.md) — the model-facing `web_search` tool that renders this provider's sources.
- [Generated configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-web-search-searxng) — every accepted config field and its source declaration.

-----

<a id="model-experience"></a>
## Model Experience

### Conversation tool result, indirectly

#### What the model sees

Through `dsh-tool-web`, the conversation model sees the URLs, titles, dates, and snippets of SearXNG results; no generated answer is included. This provider's exact failures are `SearXNG search aborted`, `SearXNG search request failed: <error>`, `SearXNG API error (HTTP <status>)` or the instance's own error text, and `SearXNG returned an unprocessable response body: <error>`. The consumer owns the error wrapper.

#### Token effect

Zero direct conversation tokens from registration. Result tokens scale with returned sources and snippets, bounded by `maxResults`.

#### KV Cache effect

Append-only; newly visible content follows the reusable request prefix and does not invalidate existing KV-cache entries.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

These limits define when the provider returns less than a deployment expects. They are current package constraints.

- **Result quality depends on the instance** — the enabled engines, rate limits, and blocking of the SearXNG instance decide which results return; an instance whose upstream engines fail returns an empty result rather than an error.
- **Availability checks only the URL** — an unreachable instance or one without the `json` format still counts as available, so the failure appears on the first search.
- **No result-count request parameter** — the instance returns its full first page and the provider discards results beyond `maxResults` locally.
- **No pagination or engine selection** — every search requests the first page with the instance's default engines, categories, and language.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

This Dev Note is working context for maintainers: open questions and undecided directions. It is explicitly non-authoritative — shipped behavior and limits live in the sections above.

#### Request parameters

SearXNG's JSON API also accepts `categories`, `engines`, `language`, `pageno`, `time_range`, and `safesearch`. Exposing them as Config fields needs a deployment that requires one; until then the instance's own defaults apply.

</details>
