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

## Build and run the worker container

Use the repository root as the build context so Docker can read the root lockfile and shared workspaces.

```sh
docker build -f apps/worker/Dockerfile -t laterbox-worker .
```

The image builds the English and Tagalog OCR data and the quantized Whisper and MiniLM models into `/app/apps/worker/models/`. The runtime includes FFmpeg and the worker's production Node dependencies. It runs as the Node image's non-root user and listens on container port 8787.

Check model files and FFmpeg inside the image without Supabase credentials.

```sh
docker run --rm laterbox-worker node --input-type=module -e \
  "import { checkWorkerModels, workerModelDirectory } from './apps/worker/dist/model-files.js'; await checkWorkerModels(workerModelDirectory())"
```

For runtime, supply `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `AI_EMBED_SECRET` through the container host's secret settings or a private env file outside the build context. The service-role key belongs on the worker. Set the same `AI_EMBED_SECRET` on the Fastify API, and point `AI_EMBED_URL` at the worker's full `/embed` URL. Use private HTTPS when running on separate hosts. For a local run, publish the listener to loopback.

```sh
docker run --rm --name laterbox-worker --stop-timeout 15 \
  --env-file /path/to/private-worker.env \
  -p 127.0.0.1:8787:8787 laterbox-worker
```
