# Deployment handoff

[F1 · Issue #19](https://github.com/jeyeldotgit/laterbox/issues/19) · [Migration plan](typescript-monorepo-migration.md)

## Vercel web build and routes

Keep the Vercel project directory at the repository root so the lockfile, `vercel.json`, and `api/` are visible together. The web build runs `npm run build -w @laterbox/web` and publishes `apps/web/dist`. The root `vercel-build` script compiles the shared packages and `@laterbox/api` before Vercel traces the functions. Each root API function passes its Node request and response to the shared Fastify adapter without using the platform's parsed body helper. [Root scripts](../package.json) · [Vercel rewrites](../vercel.json) · [Node runtime](https://vercel.com/docs/functions/runtimes/node-js) · [Function builder](https://github.com/vercel/vercel/blob/main/packages/node/src/build.ts)

| URL | Current owner | Migration handoff |
| --- | --- | --- |
| `/api/preview` | [Root preview function](../api/preview.js) | Delegates to the shared Fastify adapter. |
| `/api/search` | [Root search function](../api/search.js) | Delegates to the shared Fastify adapter. |
| `/api/ask` | [Root ask function](../api/ask.js) | Delegates to the shared Fastify adapter. |
| `/auth`, `/login`, `/signup`, `/onboarding`, `/extension`, `/capture`, `/box`, `/local` and nested paths | `vercel.json` rewrites to `/index.html` | Preserve these rewrites and direct loads, including `/box/collections/:collectionId`, `/local/settings`, and `/capture?extension`. |
| `/manifest.webmanifest`, `/share-worker.js`, and icon assets | Vite copies `public/` files to the output root | Keep origin-root URLs. The share worker handles installed PWA shares on `/capture`. |
| Extension ZIP download | Root extension build generates `extension/laterbox.zip`. Vite bundles the imported ZIP as a web asset. | Build the ZIP before Vite from the web workspace and keep the `laterbox.zip` download filename. Build it for the stage's intended web origin. |

For the F2 preview check, load a deep SPA route and both PWA static files directly. Send same-origin requests to all three API paths and check their JSON envelopes and `Cache-Control: no-store`. Use valid test credentials for the hosted search/ask success path. Confirm that browser JavaScript and the ZIP contain the expected public stage configuration. [Preview and query behavior](monorepo-api-inventory.md#current-route-behavior) · [Browser routes](../apps/web/routes.tsx) · [PWA manifest](../apps/web/public/manifest.webmanifest) · [Extension build](../apps/web/extension/build.js)

### Run Fastify standalone

Install from the root lockfile and run the API as a Node process. The start command uses the process environment and optionally loads the root `.env` file for local runs. Use the same API configuration as the Vercel functions. `GET /health` checks the listening process locally.

```sh
npm ci
npm run vercel-build
npm run start -w @laterbox/api
curl --fail http://127.0.0.1:8788/health
```

Verify the local adapter with `node --test apps/api/tests/vercel.test.mjs` after `npm run vercel-build`. The test uses synthetic requests through the actual Node entry points and checks status codes, response envelopes, and cache headers. Repeat the direct API and SPA checks against the hosted preview before rollout.

## Environment ownership by process

| Target | Variable names | Stage configuration |
| --- | --- | --- |
| Web and extension build | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_AI_PROVIDER_NAME`, `VITE_LATERBOX_URL` | Set the stage Supabase project URL and publishable key. Set the extension origin for this deployment. Set the public provider label when that stage's worker is ready and the disclosure matches. |
| Vercel functions and standalone API | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `AI_EMBED_URL`, `AI_EMBED_SECRET` | Use the stage database and caller sessions. Set the stage worker's full `/embed` URL and a server-only shared secret. Use private HTTPS connectivity where the services run on different hosts. |
| Standalone API listener | `HOST`, `PORT` | Default to `127.0.0.1:8788` locally. Vercel uses the application factory through its function adapter. |
| Local Vite proxy | `LATERBOX_API_ORIGIN` | Default to `http://127.0.0.1:8788`. Vite reads the setting for its own proxy. The browser uses relative API paths. |
| Worker service | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AI_EMBED_SECRET`, `HOST`, `PORT` | Use the same stage database as the API and the matching embedding secret for that stage. Keep the service-role key on the worker. Default to `127.0.0.1:8787` for local development. Set the container listener according to the private hosting ingress. |

Manage staging and production values separately. Inject backend secrets at runtime and leave them out of browser variables, image layers, and output artifacts. Follow the current Supabase migration sequence through `016`; the final source revalidation RPC is used by both query routes. [Root environment example](../.env.example) · [Worker environment example](../worker/.env.example) · [Current staging prerequisites](../worker/README.md#connect-a-staging-environment) · [A1 proxy decision](typescript-monorepo-migration.md#a1-workspace-decisions)

## Worker image inputs

- Use the repository root as the proposed build context for F3. The worker build needs the root npm lockfile and workspace package manifests, the `apps/worker` source, and its declared shared workspace dependencies. The runtime image needs `apps/worker/dist/main.js`, the worker and shared package runtime files, the model directory, and production dependencies for the target platform. The web bundle and Vercel functions are separate build outputs.
- Use a Node release that meets the worker's current `22.13+` requirement and supports the installed native modules. Include FFmpeg on `PATH` in the runtime image. The worker checks it before claiming jobs and invokes it for audio decoding. The model preparation step uses curl for the Hugging Face artifacts and copies the Tesseract data from installed npm packages.
- Keep model files at `apps/worker/models/`, the workspace-level location shared by model preparation and the compiled worker. The current `worker/models/` contains English and Tagalog Tesseract data, quantized Whisper Tiny English, and quantized MiniLM, each with the tokenizer or configuration files used by the model loader. Ensure runtime can read these files at startup. The provider is configured for local model files.
- Verify the built image with the worker's synthetic model and HTTP checks and the expected listener address. Stage configuration and the two-account verification belong to the deployment and integration tasks that follow this inventory.

[Worker startup checks](../worker/index.js) · [Model preparation](../worker/models.js) · [Runtime model and FFmpeg use](../worker/provider.js) · [Current verification commands](../worker/README.md#verify-without-credentials)
