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

## Rollout criteria

- Every workspace installs from the root lockfile and builds independently. API production code can boot without Vite. Worker production code can boot without the web app.
- Existing HTTP paths, stored data, and search behavior keep working against the already-applied Supabase migrations.
- Media processing, consent withdrawal, deletion, and keyword fallback pass before and after the deployment switch.
- Measure queue wait and job runtime separately from interactive search latency. Use those results when deciding whether to keep a single worker, change its size, or add scale-to-zero behavior.
