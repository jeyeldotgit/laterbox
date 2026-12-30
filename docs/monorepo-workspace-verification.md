# Workspace verification

Install from the root lockfile and run the Phase 4 check from the repository root.

```sh
npm ci
npm run verify:phase4
```

The check runs the root regression tests, workspace tests and typechecks, and the web and extension builds. Search, media, lease and release fixtures exercise the compiled Fastify API, worker and library package exports. The real-model run uses synthetic audio and images, PGlite with the repository migrations, and loopback HTTP. The Vite proxy carries the browser-relative preview, search, and ask URLs to Fastify, and Fastify reaches the worker embedding endpoint. The isolated browser build checks that a public fixture value reaches the browser and that worker dependencies and synthetic server credentials stay out.

Prepare the local models with `npm run build:packages`, `npm run build -w @laterbox/worker` and `npm run models -w @laterbox/worker`. The real-model check uses `apps/worker/models/` by default and can reuse `worker/models/` when the workspace model directory is absent. Set `WORKER_MODEL_PATH` to use a different existing model directory. FFmpeg is required.

The hosted two-account smoke test and deployment verification are tracked separately. [Migration plan](typescript-monorepo-migration.md)
