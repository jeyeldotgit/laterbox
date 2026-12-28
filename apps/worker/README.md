# TypeScript worker workspace

From the repository root, install dependencies and build the contracts, library, and worker.

```sh
npm ci
npm run build:packages
npm run build -w @laterbox/worker
npm run models -w @laterbox/worker
```

The model setup command copies the English and Tagalog OCR data and downloads the MiniLM and Whisper model files. The default is `apps/worker/models/`. Set `WORKER_MODEL_PATH` to reuse existing local model files. The worker requires FFmpeg at startup and loads inference models locally.

Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `AI_EMBED_SECRET` for the worker process, or put them in `apps/worker/.env` for local use. The compiled process checks its prerequisites before consuming jobs.

```sh
npm run start -w @laterbox/worker
```

## Verify the standalone worker

After building the shared packages and worker, run the workspace tests and then the real-model smoke check.

```sh
npm test -w @laterbox/worker
npm run verify:smoke -w @laterbox/worker
```

The tests exercise lease expiry, duplicate delivery, and opt-out against local PostgreSQL migrations. The smoke check starts the compiled worker and a synthetic Supabase fixture on loopback, verifies a note's indexing and authenticated `/embed`, then checks OCR and speech with the repository's synthetic media. It uses the configured local model directory and FFmpeg. Both checks use fixtures in place of hosted data and credentials.

For the existing deployment and Phase 4 workflow, see the [legacy worker instructions](../../worker/README.md).
