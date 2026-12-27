# Fastify API handoff

[C1 · Issue #16](https://github.com/jeyeldotgit/laterbox/issues/16) · [Migration plan](typescript-monorepo-migration.md)

The Vite dev and preview servers originally mounted the same Node handlers as the three root Vercel entry points. Vite now proxies local requests to Fastify. The browser callers send relative `POST` requests with JSON bodies. [Vite proxy](../apps/web/vite.config.js) · [Browser API client](../apps/web/services/api.ts)

## Current route behavior

Every response from these handlers has `Content-Type: application/json` and `Cache-Control: no-store`. The status applies to requests handled at the route, including method mismatches.

| Route | Request | Success | Failure |
| --- | --- | --- | --- |
| `/api/preview` | `POST` with `Content-Type: application/json` and `{ url }`. Accepts a parsed object or JSON text. | `200` with `{ title, description, image? }`. `image` is omitted when none is usable. | `422` with `{}` for a method or content-type mismatch, malformed or oversized body, invalid destination, timeout, and failed upstream preview. |
| `/api/search` | `POST` with bearer authorization and `{ owner, consentVersion, query, view, collectionId?, filter }`. `query` is nonblank and at most 512 characters. `view` is `box`, `favorites`, or `collection`. Collection view requires a collection ID. The filter uses the search filter values. | `200` with `{ hits }` from the session-scoped search RPC. | `{ hits: [] }` on failure. `405` for another method, `401` for absent or malformed bearer syntax, `400` for bad JSON or invalid input, `403` for denied or stale consent, `409` for stale or deleted result references, and `503` for dependency, timeout, or processing errors. |
| `/api/ask` | `POST` with bearer authorization and `{ owner, consentVersion, question }`. `question` is nonblank and at most 512 characters. | `200` with `{ answer }`. The answer has `status` (`missing`, `supported`, or `conflicting`) and `claims`. `missing` can legitimately have an empty claims array. | The same status rules as search with `{ answer: null }`. |

The query filter values are `All`, `link`, `note`, `image`, `voice`, `pdf`, `checklist`, `Read`, and `Unread`. The common query handler uses a string `owner` and safe-integer `consentVersion`. It checks the method and bearer syntax before reading the body, then validates the common fields. It connects to Supabase with the caller's bearer header and checks account and consent before retrieval. The consent helper checks again before returning. `ai_sources_current` rechecks the owner, consent version, and nonempty result references just before the response. Keep IDs and revisions intact in result and citation references. The `401` response is a header syntax check. The consent helper maps an RPC error response to `403`. Errors thrown by the scope check, retrieval, or final source check follow the `503` dependency path. [Query handlers](../server/search-api.js) · [Search validation](../server/ai-search.js) · [Answer validation](../server/ai-answers.js) · [Consent guard](../utils/ai/privacy.js) · [Final source check](../supabase/migrations/016_ai_sources_current.sql)

Search and Ask My Box use an eight-second abort signal for the query operation. Only the short query and server authentication reach the worker `/embed` endpoint. The API uses the worker URL from server configuration, expects HTTPS off loopback, rejects redirects, and converts worker errors to the search or ask failure envelope. The browser allows up to 15 seconds and treats `409` as a source change. [Worker client](../apps/api/src/query.ts) · [Browser timeout](../apps/web/services/api.ts)

### Preview fetch protections

- Accept HTTP and HTTPS without credentials or non-default ports. Reject invalid hosts, local hostnames, and addresses outside public unicast. Validate the DNS answer before connecting and keep the checked address pinned for that request while preserving the original host for TLS.
- Apply the same URL and resolved-address checks on every redirect, with at most five redirects. Use the same eight-second abort signal across the fetch chain. The existing DNS lookup itself receives no abort signal.
- Read only a `200` HTML or XHTML upstream response. Stop reading at the end of the head or the approximately 1 MiB read threshold. Normalize whitespace and limit title and description to 240 and 500 characters. Resolve image metadata against the validated page or document base URL. Return the resolved image URL without fetching the image.

These checks belong in the preview module and apply to both standalone and Vercel traffic. Keep the extract-only behavior independently testable with synthetic HTML. [Metadata handler](../server/metadata.js) · [Existing preview tests](../tests/linkPreview.test.js)

## Fastify implementation seam

`apps/api/src/app.ts` should export `createApiApp(options)`. Pass parsed server configuration explicitly and allow injected session creation, embedding provider, and preview-fetch dependencies. Use the real adapters by default. Keep URL validation and redirect handling inside the preview service, with an injectable lower-level resolver and transport for deterministic tests. The factory registers the routes and the C2 `GET /health` process check without opening a socket. Tests can call `app.inject()` and close the instance afterward. The health route can return `200` with `{ status: 'ok' }` without starting a Supabase or worker request.

Use route-specific body limits based on the legacy streaming limits of 8,192 for query routes and 10,000 for preview. Fastify enforces bytes and can reject requests before the handler. Map parser, size, and method errors at these app routes to the existing status, headers, and body in the table, including preview's `422`. Preserve method and bearer checks before body errors for query routes. The old raw query path parses JSON without a separate content-type check. Preserve valid JSON accepted by that path when moving to scoped parsers, while keeping preview's explicit header check. Enforce limits consistently for raw and adapter-supplied bodies. The older limits were based on string length and only applied to streamed bodies. Cover multibyte and parsed-body boundary behavior explicitly when choosing the compatibility contract for C2/C5. [Legacy body readers](../server/search-api.js) · [Preview body reader](../server/metadata.js)

`apps/api/src/server.ts` reads and validates environment at startup, calls the factory, listens on `127.0.0.1:8788` by default with `HOST` and `PORT` overrides, and closes Fastify on shutdown. Keep local-mode and preview startup usable when the optional AI provider configuration is absent. Search and ask surface the existing `503` if processing reaches an unavailable provider. F2 creates the root Vercel adapter around the same factory without importing the listening entry point. [Workspace and environment decisions](typescript-monorepo-migration.md#a1-workspace-decisions)

## C5 verification handoff

Use injection to cover each route's success and failure envelopes and `no-store`, including malformed JSON, oversized bodies, wrong methods, and authorization precedence. Inject a session denial, consent withdrawal during retrieval, a stale or deleted source at final revalidation, and a worker timeout. For preview, add deterministic allowed HTML, timeout, and declined destination and redirect cases without depending on public network availability. Keep the Phase 4 HTTP fixture for the end-to-end API, embedding, and synthetic account branch. [Search API tests](../tests/search-api.test.js) · [Release privacy tests](../tests/ai-release-privacy.test.js) · [Phase 4 HTTP fixture](../tests/fixtures/phase4-http.js)
