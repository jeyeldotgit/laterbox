# Laterbox processing worker

The worker consumes private jobs and serves query embeddings. It uses local model files and does not send saves to a third-party inference API. Run it as a long-lived Node process on a trusted host. A static site deployment alone does not start it.

## Verify without credentials

Use Node 22.13+ with npm, curl and FFmpeg. Run from the repository root.

```sh
npm ci
npm run models -w laterbox-worker
npm run verify:phase4
```

The models command downloads quantized Whisper Tiny English and MiniLM L6 v2 from Hugging Face and copies the English and Tagalog Tesseract data from npm packages. These files stay under the ignored `worker/models/` directory. The release command runs the test suite, TypeScript, the production build and real model verification. A temporary HTTP server on an ephemeral loopback port exercises the query routes, Supabase JS client and embedding endpoint. Synthetic sessions and storage fixtures replace hosted authentication and object storage. The database is an isolated PostgreSQL instance with pgvector. No configured Supabase project is contacted.

For a quick run without model files, use `npm test`. If loopback is unavailable, `npm run verify -w laterbox-worker` still exercises the local models and SQL. The legacy worker is a temporary npm workspace and installs from the root lockfile.

## Connect a staging environment

1. Use the same Supabase project for the app and the worker. Apply migrations in order through 016. On an existing Wave 1 database, apply [media](../supabase/migrations/011_ai_media.sql), [suggestions](../supabase/migrations/012_ai_suggestions.sql) and [search](../supabase/migrations/013_ai_search.sql). For Wave 3, follow 013 with [related saves](../supabase/migrations/014_related_saves.sql) and [answer passages](../supabase/migrations/015_ai_answers.sql). Apply [016](../supabase/migrations/016_ai_sources_current.sql) before deploying the Wave 4 API. Both search and answers require it to validate references immediately before returning results. The database needs pgvector in the extensions schema.
2. Set the variables in [worker/.env.example](.env.example) through worker secrets or a private `worker/.env`. Only this process needs the service role key. Use a random shared secret for `AI_EMBED_SECRET`. Start with `npm run dev:worker` from the repository root. The worker checks its files and FFmpeg before leasing jobs.
3. Configure the app server using the [root example](../.env.example). Set the same `AI_EMBED_SECRET` and point `AI_EMBED_URL` to the worker's `/embed` endpoint. Loopback works on the same host. For a separate host use a private HTTPS endpoint. Never prefix either secret with `VITE_`. Vite proxies local `POST /api/search` and `POST /api/ask` to Fastify. The Vercel functions still serve the hosted paths. Only the query or question goes to the embedding endpoint. Ask My Box quotes the retrieved text directly and requires no generative model.
4. Set the public label `VITE_AI_PROVIDER_NAME` to the actual operator, for example `Laterbox’s self-hosted worker`, then rebuild or restart the app. Leave the label unset until processing is available. In **Settings → Preferences**, opt in on a test account. Try a screenshot and an English memo, correct a phrase, search for it, then switch accounts and confirm isolation.
5. Disabling processing clears queued work, corrections, extractions, suggestions and vectors. Archiving removes derived data for that save. Restoring queues fresh processing. Accepted tags and collection assignments stay on the original save.

### Staging smoke checks

Use two test accounts with different private notes and no personal data. On the first account, save the whiteboard and memo from `tests/fixtures/ai/`, plus a note containing `git reset --soft HEAD~1`. Wait for indexing.

- Find “Friday at noon”, open the original, and check the memo under Related saves. Ask “What should I bring to the review?” and open both citations.
- Correct the image text, confirm the old phrase disappears, and repeat the search after reindexing. Delete the memo. Retry the question and verify removed sources stay absent.
- Switch accounts and confirm no previous results or citations appear. Verify a missing-evidence question and keyword fallback with the staging embed service unavailable. Restore it and confirm recovery.
- Dismiss an organization choice and confirm the save is unchanged. Turn off processing on the test account, save a new note, and find it by keyword.

## Initial limits

- Processing is opt-in. The runner leases one job at a time, idles for five seconds when empty and caps each account at 100 job attempts per UTC day. A media save generally uses three jobs. Backfills may span multiple days.
- OCR accepts up to 10 MB and 50 million pixels. The worker normalizes rotation and scales to 3,500 pixels on the longest side. Voice decoding caps at ten minutes and runs in 28-second windows. Silence and low-confidence OCR are filtered. The one-minute job timeout can still limit long recordings. Speech recognition currently targets English. The multilingual candidate mistranscribed the reference memo.
- Suggestions compare up to 100 existing options against the first 1,000 characters of the 8,000-character input. Up to three matches are displayed. Both ranking paths start at a cosine threshold of 0.35.
- Semantic indexing uses up to 64 overlapping 480-character passages per save. Queries up to 512 characters return up to 30 semantic matches. Longer queries, outages and disabled processing retain keyword search. PDF indexing uses existing text fields, without extracting new page text.
- Test latency and resource use with representative libraries before rollout. The embedding endpoint allows four concurrent requests per process. Keep the worker isolated from the public web and apply request limits at the app gateway.
