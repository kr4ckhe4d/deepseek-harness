---
description: "面向 ctx.web 的 SearXNG 搜索提供方：部署方如何通过自托管 SearXNG 实例的免密钥 JSON 搜索 API 接入网页搜索。"
kind: "package-reference"
---

# @deepseek-ai/dsh-web-search-searxng

[English](README.md) | 中文

## 概述

借助 `dsh-web-search-searxng`，harness 通过自托管的 [SearXNG](https://github.com/searxng/searxng) 元搜索实例的 JSON API（`GET /search?format=json`）搜索网页，无需 API 密钥。当部署方自行运行 SearXNG 实例，并希望搜索不消耗模型轮次、也不按次计费时，选择本包。SearXNG 实例由用户自行部署，因此本提供方没有默认端点，在部署方设置 `baseURL` 之前保持不可用。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

在已加载 web 服务的组合中挂载本提供方；它注册为 `searxng` 搜索提供方，`ctx.web.search()` 通过 web 服务的[提供方选择](../web/README.zh.md#provider-selection)解析到它，部署方也可以用 `searchProvider: searxng` 固定选择它。

### 最小配置

base bundle 以空 `baseURL` 提供本提供方条目；部署方将其指向自己的实例。

```yaml
- id: web-search-searxng
  name: '@deepseek-ai/dsh-web-search-searxng'
  config:
    baseURL: http://searxng.internal:8080
- id: web
  config:
    searchProvider: searxng
```

| 字段 | 默认值 | 含义 |
|---|---|---|
| `baseURL` | 空 | SearXNG 实例基址；去掉一个结尾斜杠后追加 `/search`。在该值能解析为绝对 URL 之前，提供方报告自身不可用 |

SearXNG 实例必须在其 `search.formats` 设置中启用 `json` 输出格式；未启用的实例会返回 HTTP 错误。

### 搜索返回什么

每条带 URL 的 SearXNG 结果成为一个来源：`url` 和 `title` 直接对应，`content` 映射为 `snippet`，`publishedDate` 映射为 `publishedAt`；空的可选字段会被省略，没有 URL 的结果会被丢弃。由于 SearXNG 不生成答案，搜索结果的 `content` 始终省略。SearXNG 的 JSON API 不接受结果数量参数，因此提供方保留排名靠前、最多 `maxResults` 条的前缀，web 服务会再次强制该上限。

### 失败与恢复

失败抛出 `WebError`：调用方取消（包括读取响应体期间的中止）为 `WEB_ABORTED`；传输失败、HTTP 错误状态和无法解析的响应体为 `WEB_PROVIDER_ERROR`。HTTP 错误在 JSON 错误体带有 `error` 或 `message` 字段时报告该字段，否则报告状态码。HTTP 重定向会被拒绝。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

本节说明提供方的构造方式；可观察行为已在[使用本包](#use-this-package)中完整描述。

### 源码地图

| 文件 | 作用 |
|---|---|
| [`src/index.ts`](src/index.ts) | 配置 schema，以及向 `ctx.web` 注册提供方 |
| [`src/provider.ts`](src/provider.ts) | `SearxngSearchProvider`：请求发送、错误映射和结果规范化 |
| [`src/types.ts`](src/types.ts) | SearXNG JSON 线上类型 |

### 请求流程

一次搜索以 `accept: application/json` 并禁用重定向的方式发送 `GET <baseURL>/search?q=<query>&format=json`，然后按 SearXNG 的排名顺序将 `results[]` 映射为规范化来源。可用性是检查 `baseURL` 能否解析为绝对 URL 的本地判断；它不会向实例发送请求。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

当包级约定不够用时，阅读以下页面。

- [Web 子系统](../../../docs/subsystems/web.zh.md)——搜索请求与结果词汇及错误码。
- [Web 包地图](../README.zh.md)——web 包家族及各自的角色。
- [dsh-web](../web/README.zh.md)——本提供方注册进入的 web 服务。
- [dsh-tool-web](../tool-web/README.zh.md)——渲染本提供方来源的面向模型的 `web_search` 工具。
- [生成的配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-web-search-searxng)——所有可接受的配置字段及其源码声明。

-----

<a id="model-experience"></a>
## 模型体验

### 间接影响：对话工具结果

#### 模型看到什么

通过 `dsh-tool-web`，对话模型看到 SearXNG 结果的 URL、标题、日期和摘要；不包含生成的答案。本提供方的确切失败文本为 `SearXNG search aborted`、`SearXNG search request failed: <error>`、`SearXNG API error (HTTP <status>)` 或实例自身的错误文本，以及 `SearXNG returned an unprocessable response body: <error>`。错误包装由消费方负责。

#### Token 影响

注册本身不产生直接的对话 token。结果 token 随返回的来源和摘要增长，受 `maxResults` 约束。

#### KV Cache 影响

仅追加；新可见内容位于可复用请求前缀之后，不会使已有 KV cache 条目失效。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

这些限制说明提供方何时返回少于部署方预期的内容。它们是本包当前的约束。

- **结果质量取决于实例**——SearXNG 实例启用的引擎、限流和屏蔽决定返回哪些结果；上游引擎失败的实例返回空结果而不是错误。
- **可用性只检查 URL**——无法访问的实例或未启用 `json` 格式的实例仍算作可用，因此失败在第一次搜索时才出现。
- **没有结果数量请求参数**——实例返回完整的第一页，提供方在本地丢弃超出 `maxResults` 的结果。
- **不支持分页或引擎选择**——每次搜索都以实例默认的引擎、类别和语言请求第一页。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文——点击展开</summary>

本开发备注是给维护者的工作上下文：未决问题和尚未确定的方向。它明确不具权威性——已发布的行为和限制以上文各节为准。

#### 请求参数

SearXNG 的 JSON API 还接受 `categories`、`engines`、`language`、`pageno`、`time_range` 和 `safesearch`。将它们作为 Config 字段公开需要有部署确实需要其中之一；在此之前沿用实例自身的默认值。

</details>
