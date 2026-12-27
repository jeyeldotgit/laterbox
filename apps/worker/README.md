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

For the existing deployment and Phase 4 workflow, see the [legacy worker instructions](../../worker/README.md).
