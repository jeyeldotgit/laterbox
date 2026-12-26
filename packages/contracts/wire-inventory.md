# Existing wire contracts (B1)

[The synthetic fixtures](./fixtures/wire.mjs) are shared examples for the workspace ports. The current Vercel and Vite adapters serve the same browser handlers. The worker serves its query route directly. JSON responses include `Content-Type: application/json` and `Cache-Control: no-store`, including the worker's empty error responses.

The workspace schemas validate decoded values. The HTTP adapters keep responsibility for method, authentication, parsing order, body limits, timeout, and status codes. For search and ask, check `queryScopeSchema` before consent and validate the query fields inside the same consent flow as the legacy handlers. For `/embed`, check for a null parsed body before the query schema to retain the existing `503` path for null or failed decoding and `400` for other decoded values with an invalid query.

## Preview

`POST /api/preview` takes `{ url: string }` without authentication. The handler requires the request media type to start with the exact `application/json` token before an optional semicolon. A streaming body and the URL string each have a 10,000 JavaScript string-unit limit. Parsed bodies supplied by the adapter skip the streaming limit. The network request has an eight-second timeout.

| Status | Body | When |
| --- | --- | --- |
| `200` | `{ title: string, description: string, image?: string }` | The fetch produces HTML. Title and description can be empty and are capped at 240 and 500 string units after whitespace normalization. A missing image is omitted in JSON. |
| `422` | `{}` | Wrong method or content type, unreadable or invalid body, rejected URL or redirect, unrecognized response, upstream failure, or timeout. |

The metadata handler and browser client implement this behavior. [Metadata handler](../../server/metadata.js) · [Browser preview client](../../apps/web/hooks/usePreview.js)

## Search and Ask My Box

Both endpoints take `POST` and `Authorization: Bearer <caller session token>`. The shared parser accepts an already parsed object or JSON in a string. With a raw stream, it decodes UTF-8 and rejects accumulated bodies above 8,192 JavaScript string units. The browser sets `Content-Type: application/json`. The legacy handlers do not separately enforce the media type. Both requests carry `owner` as a string and `consentVersion` as a safe integer. Supabase verifies the caller's ownership and current consent before and after query work. The work receives an eight-second timeout signal.

| Route | Additional request fields | Success body |
| --- | --- | --- |
| `/api/search` | `query` is a nonblank string of up to 512 string units. `view` is `box`, `favorites`, or `collection`. `filter` is `All`, `link`, `note`, `image`, `voice`, `pdf`, `checklist`, `Read`, or `Unread`. `collectionId` is a collection UUID for `collection`; the handler checks truthiness and passes it to the UUID-typed RPC. Other views ignore it. | `{ hits: Hit[] }` |
| `/api/ask` | `question` is a nonblank string of up to 512 string units. | `{ answer: { status, claims } }`. Status is `missing`, `supported`, or `conflicting`. Claims are `{ text: string, citations: Hit[] }`. `missing` has an empty claims array. |

`Hit` carries `ref`, `title`, `excerpt`, and numeric `score`. The reference is `{ table, id, revision }`. Bookmark IDs are positive PostgreSQL bigint values serialized as decimal strings, including values above the JavaScript safe-integer range. For `items`, `id` is a UUID string. `revision` is a UUID string for both tables. A reference identifies a specific revision in the caller's library.

| Status | When |
| --- | --- |
| `200` | Results, an empty search result, or a `missing` answer. |
| `405` | Method other than `POST`. This check precedes authorization. |
| `401` | Missing or malformed bearer header. A syntactically valid token without an authorized scope reaches the consent check. |
| `400` | Malformed or oversized streaming JSON, invalid `owner` or `consentVersion`, or invalid route query fields. The consent preflight precedes route-specific validation. |
| `403` | Unauthorized caller scope, owner mismatch, consent mismatch or withdrawal, or a scope lookup that returns an error. |
| `409` | The final source check rejects one or more returned references after retrieval. The service discards the whole response. |
| `503` | Provider or retrieval RPC throws, timed query fails, or the final source RPC returns an error. |

Every error on search returns `{ hits: [] }`. Every error on ask returns `{ answer: null }`. Sources [query handlers](../../server/search-api.js), [search](../../server/ai-search.js), [answers](../../server/ai-answers.js), and [save references](../../utils/ai/contracts.js).

## Query embedding

`POST /embed` takes `{ query: string }` and `Authorization: Bearer <shared server secret>`. The query must be nonblank and at most 512 string units. The worker sends the original string to the provider in a one-element array and gives the provider an eight-second timeout signal. A successful response is the provider's JSON result without an envelope. Today the worker returns one 384-element numeric vector. Search checks vector count, dimension, finite values, and at least one nonzero entry after receiving it.

| Status | Body | When |
| --- | --- | --- |
| `200` | `number[][]` | Successful provider response. |
| `404` | Empty | A request other than `POST /embed`, including a query string on the request URL. |
| `401` | Empty | Missing or incorrect bearer secret. |
| `429` | Empty | Four embedding requests are already active. |
| `400` | Empty | The parsed object has a missing, blank, non-string, or oversized `query`. |
| `503` | Empty | JSON parsing or streaming body limit fails, or the provider throws. |

Source [worker query handler](../../worker/query.js), [provider](../../worker/provider.js), and [API client](../../server/search-api.js).

## Queue lease RPCs

The worker calls `claim_ai_job({ operations })` with an array drawn from `ocr`, `transcribe`, `embed`, and `suggest`. A claim returns `null` when no job is available, or `{ id, owner, lease, operation, state: 'running', ref }`. `id`, `owner`, and `lease` are UUID strings. The reference shape is shared with query hits. The lease response omits the expiry and consent version because the database checks both. Leases last two minutes. Attempts are capped at three per job and 100 per account per UTC day.

| RPC | Parameters beyond `{ job_id: id, token: lease }` | Result |
| --- | --- | --- |
| `ai_job_current` | None | Boolean for the current lease and consent. |
| `finish_ai_job` | `{ outcome: 'succeeded'\|'failed'\|'retry', result_text: string\|null }`. Successful OCR or transcription sends text. Retry and failure send `null`. | Boolean indicating acceptance. An accepted retry is requeued if attempts remain. |
| `finish_embed_job` | `{ passages: Array<{ excerpt: string, embedding: number[] }> }`. At most 64 passages. Each nonempty excerpt is at most 480 characters and each vector has 384 dimensions. | Boolean indicating acceptance. |
| `finish_ai_suggestions` | `{ choices: Array<{ kind: 'tag'\|'collection', value: string, label: string }> }`. The RPC rechecks current choices by kind and value and stores at most three. | Boolean indicating acceptance. |

The runner reports `idle` with no job, `discarded` for a rejected lease or completion, and `succeeded`, `failed`, or `retry` when the writer accepts its result. Transport and database errors throw to the runner's caller. Sources [runner](../../server/ai-worker.js), [lease migration](../../supabase/migrations/010_ai_jobs.sql), [suggestion writer](../../supabase/migrations/012_ai_suggestions.sql), and [embedding writer](../../supabase/migrations/013_ai_search.sql).
