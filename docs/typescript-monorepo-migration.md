# Laterbox TypeScript monorepo migration

Move the web app, Fastify API, and AI worker into explicit npm workspaces. Give each app its own build and runtime entry point. Keep Supabase as the database, auth, storage, and queue. This plan covers the code migration and rollout verification. Hosting purchases, production cutover, and Fly scale-to-zero behavior are separate decisions.

## Target layout

| Workspace | Responsibility |
| --- | --- |
| `apps/web` | React and Vite, browser clients, UI, PWA, and extension build integration |
| `apps/api` | Fastify routes for preview, search, and Ask My Box. Owns request validation, sessions, consent, and source checks |
| `apps/worker` | Queue runner, OCR, speech, embeddings, suggestions, and authenticated `/embed` |
| `packages/contracts` | Shared request and response schemas, job payloads, and save references |
| `packages/library` | Browser-safe functions shared by web, API, and worker, including searchable save fields |
| `supabase/` | Existing migrations at the repository root |

Keep the existing browser paths `/api/preview`, `/api/search`, and `/api/ask`. Vite forwards them to Fastify in development. Keep an HTTP adapter for the existing Vercel deployment during rollout. The same API package can start as a standalone process. The worker builds and runs independently and keeps its own credentials and model dependencies.

### A1 workspace decisions

| Workspace | npm package | Source entry and output |
| --- | --- | --- |
| `apps/web` | `@laterbox/web` | `index.html` and `main.jsx` move together. Vite writes `apps/web/dist`. E4 types the browser entry point. |
| `apps/api` | `@laterbox/api` | `src/app.ts` exports the Fastify factory and `src/server.ts` starts the standalone process. Node runs `dist/server.js`. The Vercel handlers in root `api/` use the factory. |
| `apps/worker` | `@laterbox/worker` | `src/main.ts` starts the queue and embedding listener using the factory in `src/index.ts`. Node runs `dist/main.js`. Model files live under `apps/worker/models/` for both source tooling and the compiled process. |
| `packages/contracts` | `@laterbox/contracts` | `src/index.ts` exports boundary types and schemas. The package exposes built JavaScript and declarations from `dist/`. |
| `packages/library` | `@laterbox/library` | `src/index.ts` exports browser-safe library functions. The package exposes built JavaScript and declarations from `dist/`. |

Use one root npm lockfile for `apps/*` and `packages/*`. Leave Supabase migrations at `supabase/migrations/`. During the migration, keep the existing root Vite and Vercel build paths usable until the workspace build and adapter take over.

| Local endpoint | Configuration |
| --- | --- |
| Web at `http://127.0.0.1:5173` | Browser URLs stay relative. Vite forwards `/api/preview`, `/api/search`, and `/api/ask` unchanged to the API. Hosted traffic uses the same paths through root `api/`. |
| API at `http://127.0.0.1:8788` | Standalone defaults to loopback and accepts `HOST` and `PORT` in its process environment. Use `LATERBOX_API_ORIGIN` to change the local Vite proxy target. |
| Worker at `http://127.0.0.1:8787/embed` | The API calls the worker using `AI_EMBED_URL` and `AI_EMBED_SECRET`. The worker keeps its own `HOST` and `PORT` settings. |

| Owner | Environment |
| --- | --- |
| Web build and extension | Keep `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_AI_PROVIDER_NAME`, and `VITE_LATERBOX_URL` in the existing web configuration. Vite and the extension build resolve local web configuration from the repository root during the move. |
| API process and Vercel functions | Read the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to create a caller-scoped database client. `AI_EMBED_URL` and `AI_EMBED_SECRET` are server configuration. `LATERBOX_API_ORIGIN` is for the Vite process only. |
| Worker process | Read `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AI_EMBED_SECRET`, `HOST`, and `PORT` from the worker environment. The worker alone receives the service-role key. Share the embedding secret with the API through the environment. |

Vite serves the web `public/` files at the origin root. Preserve `/manifest.webmanifest`, `/share-worker.js`, the icon URLs, and `/capture` for installed PWA shares. Keep the extension source and build under the web workspace. It currently generates `extension/unpacked/` and `extension/laterbox.zip`; the app imports the zip as a Vite asset and the browser downloads it as `laterbox.zip`. Preserve that download and the `/capture?extension` handoff after relocation.

### Foundation checkpoint

- B1/B2 record and validate existing wire shapes in [`packages/contracts`](../packages/contracts/wire-inventory.md). The first local runtime workspaces build from the updated root lockfile.
- The [API](monorepo-api-inventory.md) and [worker](monorepo-worker-inventory.md) handoffs cover C1/D1. C2 exposes the Fastify factory and `/health`. D2 exposes the typed queue and provider boundary. C3/C4 and D3/D4 wire the business routes and live worker process.
- The [web inventory](monorepo-web-inventory.md) covers E1. E2 moves the app, PWA assets, and extension into `apps/web`. Root Vite still writes `dist/` for the current deployment, and the root extension build mirrors the workspace outputs for existing installs. Root server utilities and the legacy worker remain available during the cutover.
- The [deployment inventory](monorepo-deployment-inventory.md) covers F1. The current root Vercel handlers and the legacy worker start command are the active API and worker entry points until their workspace replacements pass.

### Local web and API

Run `npm run dev:api` in one terminal and `npm run dev` in another. Both use the root Vite env files in development mode, including `.env.local` and `.env.development.local`. Vite forwards the three existing `/api/` paths to `http://127.0.0.1:8788`. Set `LATERBOX_API_ORIGIN` in the root environment to use another Fastify endpoint. After building the web app, run `npm run dev:api -- --mode production` with `npm run preview` to use the production-mode env files. Pass the same `--mode` to both commands when using a custom mode. The browser reads relative URLs in both modes. Device-only search continues to use the local library if the API is unavailable.

## Parallel assignments

**After A1, start A2, B1, C1, D1, E1, F1, and G1 in parallel.** API and worker can develop against fixtures while web relocation and deployment work proceed. Task IDs in the last column are merge prerequisites.

| Group | File ownership |
| --- | --- |
| A · Workspace | Root manifests, lockfiles, base TypeScript config, root scripts |
| B · Contracts | `packages/contracts/`, `packages/library/`, shared package tests |
| C · API | `apps/api/` and API contract tests |
| D · Worker | `apps/worker/` and worker tests |
| E · Web | `apps/web/`, Vite config, PWA and extension source and build |
| F · Deployment | Root `api/` adapters, `vercel.json`, worker container files, environment examples |
| G · Integration | Existing regression tests that span multiple apps, verification commands in coordination with A, and rollout results |

Only A edits or regenerates root lockfiles. Each owner declares dependencies in their own workspace manifest. Coordinate imports before deleting legacy files. Keep new production imports within an app or through declared workspace packages. The web can import shared contracts and pure helpers.

## A · Workspace foundation

| ID | Task | Needs |
| --- | --- | --- |
| A1 | Confirm workspace paths, package names, entry points, API URLs, and environment ownership against the current repo. Record where the extension and service worker assets are served. | — |
| A2 | Configure npm workspaces and base TypeScript settings. Give browser and Node packages separate compiler settings. Allow incremental JS migration in the web app. | A1 |
| A3 | Wire root install, dev, build, test, and typecheck scripts. Generate one lockfile and verify a clean install. Remove the legacy worker lockfile after its workspace install works. | A2, B2, C2, D2, E2 |

## B · Shared contracts and library functions

| ID | Task | Needs |
| --- | --- | --- |
| B1 | Inventory current wire shapes for preview, search, answers, embedding requests, and leased jobs. Record existing response codes and make shared fixtures. | A1 |
| B2 | Add TypeScript types and runtime schemas for HTTP and job boundaries. Preserve bookmark IDs as strings, consent versions, citation revisions, and the existing response envelopes. | B1 |
| B3 | Move shared pure functions into `packages/library` and test browser-safe imports. Preserve keyword matching and the exact field ordering used by indexed excerpts. Keep server credentials and inference dependencies outside both shared packages. | B1, B2 |

## C · Fastify API

| ID | Task | Needs |
| --- | --- | --- |
| C1 | Inventory route behavior, including metadata preview and its URL validation, and define the Fastify app factory and standalone entry point. | A1 |
| C2 | Implement the TypeScript app factory, environment validation, request body limits, and health endpoint. Allow tests to create the app without binding a port. | C1, B1 |
| C3 | Port search and Ask My Box. Preserve session and consent checks, source revision validation, cache headers, outage responses, and stale-result handling. Call worker `/embed` through a typed client. | C2, B2, B3 |
| C4 | Port metadata preview, preserving its URL and redirect protections, timeouts, and response shape. | C2, B2 |
| C5 | Run route contract tests against Fastify, including malformed input, invalid sessions, remote timeout, consent withdrawal, and source deletion during a request. | C3, C4 |

## D · Separate AI worker

| ID | Task | Needs |
| --- | --- | --- |
| D1 | Map worker imports and runtime dependencies. Assign job handlers to the worker and shared query types and pure text helpers to the shared packages. | A1 |
| D2 | Create the worker workspace build and entry point. Type the queue loop, environment, lease handling, and provider boundary. | D1, B1 |
| D3 | Port OCR, transcription, embeddings, and suggestion handlers. Preserve private asset reads, retries, timeouts, revision checks, and model setup. | D2, B2, B3 |
| D4 | Port authenticated `/embed` and preserve the wire format, concurrency limit, and abort behavior. Handle shutdown by stopping new claims and letting active work finish within the host shutdown window. | D2, B2 |
| D5 | Build and run the worker independently. Exercise expired leases, duplicate delivery, opt-out, and real-model smoke tests with synthetic saves. | D3, D4 |

## E · Web and development workflow

| ID | Task | Needs |
| --- | --- | --- |
| E1 | Inventory moves for routes, public assets, capture and share routes, Vite plugins, and extension packaging. | A1 |
| E2 | Move the app to `apps/web`. Keep the existing UI behavior and preserve PWA and extension output locations and URLs. | E1 |
| E3 | Replace Vite's direct server imports with an HTTP proxy for local development. Use typed API clients with relative URLs, including existing cancellation and keyword fallback. | E2, B2, B3, C2 |
| E4 | Type the web entry points and API-facing services. Track any remaining JS view files for incremental conversion. Verify local mode, auth, capture, PWA sharing, and the extension build. | E3 |

## F · Deployment and configuration

| ID | Task | Needs |
| --- | --- | --- |
| F1 | Map current Vercel routes and environment variables to the new packages. Identify the worker build context, model location, and FFmpeg dependency. | A1 |
| F2 | Wire Vercel entry points to the Fastify API through a thin adapter. Check direct requests and SPA rewrites in a preview deployment. Also document how to run Fastify standalone. | F1, C5, E3 |
| F3 | Package the worker as a deployable container. Include model setup, FFmpeg, and Node dependencies. Keep service-role credentials on the worker and document the shared embedding secret. | F1, D5 |
| F4 | Document deploy order, stage-specific configuration, and rollback to the previous app and worker releases. Start staging with one worker and verify behavior before changing lifecycle settings. | F2, F3 |

## G · Integration and release

| ID | Task | Needs |
| --- | --- | --- |
| G1 | Record the current verification baseline and nominate coverage for same-origin API paths, media processing, deletion, and two-account isolation. | A1 |
| G2 | Point cross-app tests at workspace exports. Run clean install, package typechecks, web and extension builds, and the real-model HTTP verification. Verify browser builds exclude worker dependencies and server credentials. | A3, C5, D5, E4, G1 |
| G3 | Verify web → API → worker → Supabase in staging with synthetic saves and two accounts. Exercise local fallback, outage recovery, and pending jobs across a worker restart. Record search latency and queue wait. | F4, G2 |
| G4 | Remove obsolete root runtime copies after their replacement paths pass. Re-run verification from a clean checkout and record the release candidate and rollback target. Production promotion follows the staging result. | G3 |

### G1 verification baseline

The pre-migration baseline is Phase 4 on `976c785`. With Node 26.15.1 and npm 12.2.3, `npm test` passed all 24 test files, `tsc --noEmit` passed, `npm run build` produced the Vite app and extension, and `npm --prefix worker run verify -- --http` passed with local inference models. The HTTP fixture uses synthetic sessions, simulated Supabase transport, and a temporary loopback port. See [the Phase 4 release results](v2-phase-4-make-sense-of-everything.md#wave-4--local-release-results).

| Coverage | Baseline evidence | Migration check |
| --- | --- | --- |
| Same-origin API | [`linkPreview.test.js`](../tests/linkPreview.test.js), [`search-api.test.js`](../tests/search-api.test.js), and [`phase4-http.js`](../tests/fixtures/phase4-http.js) cover the legacy handlers. | C5 compares Fastify responses to the existing contracts. G2 exercises all three relative URLs through the web proxy. F2 exercises the Vercel adapter and SPA rewrites in preview. |
| Media and jobs | [`ai-release-media.test.js`](../tests/ai-release-media.test.js) covers synthetic queued media and [`worker/verify.js`](../worker/verify.js) runs the OCR, speech, and embedding models. | D5 verifies independent worker startup, expired leases, retries, and opt-out. G2 repeats real-model verification through the workspace boundaries. |
| Deletion and consent | [`ai-release-retrieval.test.js`](../tests/ai-release-retrieval.test.js) checks corrections and source deletion. [`ai-release-privacy.test.js`](../tests/ai-release-privacy.test.js) covers stale results and in-flight withdrawal. | C5 keeps the stale-source and consent behavior through Fastify. G3 repeats deletion and opt-out with hosted auth and storage. |
| Two-account isolation | [`ai-database.test.js`](../tests/ai-database.test.js), [`ai-release-privacy.test.js`](../tests/ai-release-privacy.test.js), and the HTTP fixture cover account scoping with fixture sessions. | G3 uses two staging accounts with synthetic saves and checks search, citations, and account switching. |

## Rollout criteria

- Every workspace installs from the root lockfile and builds independently. API production code can boot without Vite. Worker production code can boot without the web app.
- Existing HTTP paths, stored data, and search behavior keep working against the already-applied Supabase migrations.
- Media processing, consent withdrawal, deletion, and keyword fallback pass before and after the deployment switch.
- Measure queue wait and job runtime separately from interactive search latency. Use those results when deciding whether to keep a single worker, change its size, or add scale-to-zero behavior.
