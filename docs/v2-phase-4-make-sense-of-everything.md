# Laterbox v2 · Phase 4 · Make sense of everything

[Previous · Come back later](v2-phase-3-come-back-later.md) · [Start · Save anything](v2-phase-1-save-anything.md)

**Goal** — Find a save from what the user remembers, even when the title or tags are missing.

## Delivery order

- [x] **Searchable media.** Extract text from screenshots and transcribe voice memos. Let the user inspect and correct extracted text while preserving the original.
- [x] **Organization suggestions.** Suggest existing tags and collections. Require acceptance before changing an item.
- [x] **Semantic search.** Combine meaning-based matches with keyword search. Preserve exact code, filename and URL matches. Show a relevant excerpt for each result.
- [x] **Related items.** Show a few relevant saves inside item details. Hide the section when matches are weak.
- [x] **Ask My Box.** Answer questions using accessible saves. Link each claim to its source and say when the library lacks evidence.

## Keep users in control

Use the existing search field and item details. Keep basic capture and keyword search usable without AI. Explain what leaves the device before enabling remote processing. Keep device-only items local unless explicitly imported. Scope derived text and search indexes to the owner and remove stale entries on edits or deletion.

## Release checks

These checks cover the local release candidate with synthetic saves. Hosted Supabase verification is tracked separately in the [staging checklist](../worker/README.md#staging-smoke-checks).

- [x] A student finds a whiteboard photo by a phrase visible in the image and can inspect the original.
- [x] A developer finds a command by exact text and a related note by description.
- [x] A user can decline suggestions, disable processing and still save and search normally.
- [x] Test missing evidence, provider outages, deleted content and account switching. Answers and results must never expose another user's saves.

## Parallel work plan

Keep the delivery list above as release milestones. Each checkbox below is an independently reviewable task. **Needs** lists prerequisites for merging that task. Start UI and provider work with fixtures while the live integrations are in progress.

Wave 2 uses Supabase Postgres with pgvector, a private job queue, a same-origin search API and a separate Node worker. See the [worker setup](../worker/README.md) for deployment and local tests.

| Workstream | Start immediately | Ready for integration when |
| --- | --- | --- |
| A · Shared contracts and test data | A1, A2, A3 | Consumers agree on sample requests and responses |
| B · Privacy and access | B1 | B5 passes |
| C · Background jobs | C1 | C6 passes |
| D · Searchable media | D1, D2, D3 | D7 passes |
| E · Organization | E1 | E5 passes |
| F · Search | F1 | F7 passes |
| G · Related items | G1 | G4 passes |
| H · Ask My Box | H1 | H5 passes |

**To avoid merge conflicts**, A owns shared types and fixtures. B owns settings and the processing permission check. C owns queue wiring. D, E and G each build a separate component. D3 owns their shared placement in item details. F owns the library search field and keyword matcher, including the D7 integration. H owns the answer panel. Reserve distinct migration numbers before parallel SQL work.

### A · Shared contracts and test data

- [x] **A1** Define a save reference using source table (bookmarks or items), ID and content revision. Include examples of edits and deletions.
- [x] **A2** Define sample job states, extracted text, suggestions, search hits with excerpts, and answers with per-claim citations. Include empty and error responses.
- [x] **A3** Build synthetic fixtures for two accounts and a device library. Include a whiteboard photo, voice memo, code snippet, URL, filename and unrelated note.
- [x] **A4** Provide fake provider responses for success, timeout, rate limit and invalid output. **Needs A2.**

### B · Privacy and access

- [x] **B1** Draft opt-in copy listing which files, text and queries leave the device, their recipients and how to turn processing off.
- [x] **B2** Persist an off-by-default account preference and expose it in Settings. **Needs B1.**
- [x] **B3** Derive the owner from the authenticated session and check access to the requested save. Reject cross-account references. **Needs A1.**
- [x] **B4** Gate remote jobs and queries on consent. Keep device saves local until explicitly imported. Recheck before dispatch and discard results after opt-out. **Needs B2, B3.**
- [x] **B5** Test opt-out during processing, account switching and device-only capture. Verify no new remote calls and no previous account results. **Needs A3, B4.**

### C · Background jobs and data lifecycle

- [x] **C1** Benchmark OCR, transcription and embedding candidates on synthetic samples. Record runtime, cost, limits and data handling.
- [x] **C2** Store private jobs and derived text with owner policies. Deduplicate by owner, save, revision and operation. **Needs A1, A2, B3.**
- [x] **C3** Queue eligible creates, edits and opt-in backfills without blocking capture. Verify retries cannot enqueue duplicate work. **Needs B4, C2.**
- [x] **C4** Implement the runner with server-only credentials, timeouts, bounded retries and per-account usage limits. **Needs A4, C3.**
- [x] **C5** Invalidate derived data on edits, purge it on deletion and reject late writes for outdated revisions. Provide the same cleanup path for suggestions and vectors. **Needs C2.**
- [x] **C6** Simulate duplicate delivery, a provider outage and deletion mid-job. Verify capture succeeds and stale content stays absent. **Needs C4, C5.**

### D · Searchable media

- [x] **D1** Prepare a screenshot and whiteboard test set with expected phrases, including an unreadable image.
- [x] **D2** Prepare voice samples with expected phrases, including silence and unsupported audio.
- [x] **D3** Map item detail placement beside the original media. Provide independent slots for extracted text, suggestions and related saves.
- [x] **D4** Connect the OCR handler to private original images and save recognized text. Test against D1 and reject noise from unreadable images before indexing. **Needs C1, C4, C5, D1.**
- [x] **D5** Connect the transcription handler to voice memos and save transcripts. Test against D2 and suppress transcripts for silence before indexing. **Needs C1, C4, C5, D2.**
- [x] **D6** Show pending, failed and ready states. Allow correcting text without overwriting the media. Trigger reindexing and protect corrections from late retries. **Needs A2, C3, C5, D3.**
- [x] **D7** Include extracted text in keyword search. Find both samples by phrase, correct the phrase and verify the old match disappears. Open the original from each result. **Needs D4, D5, D6, F1.**

### E · Organization suggestions

- [x] **E1** Specify examples of useful, duplicate and irrelevant suggestions using existing tags and collections.
- [x] **E2** Build a validator that rejects unknown, foreign and already-applied choices. **Needs A2, E1.**
- [x] **E3** Generate and store suggestions for the current revision without modifying the save. **Needs C4, C5, E2.**
- [x] **E4** Show accept and dismiss actions with fixtures. Apply only confirmed changes through the existing library update flow. **Needs D3, E2.**
- [x] **E5** Connect live suggestions. Test dismissal, stale choices, deleted collections and failed updates. **Needs E3, E4.**

### F · Hybrid search and indexing

- [x] **F1** Add regression tests for exact code, filenames, URLs, filters and pin ordering using the existing keyword search.
- [x] **F2** Build searchable passages from save fields and optional corrected media text. Retain source references for excerpts. **Needs A1, A3.**
- [x] **F3** Create the owner-scoped vector table and similarity query. Test that another account cannot read matches. **Needs B3, C1, C5.**
- [x] **F4** Embed changed passages and backfill eligible saves. Verify edits and deletions remove outdated vectors. **Needs C4, F2, F3.**
- [x] **F5** Expose ranked matches with excerpts and source IDs. Enforce access and active filters before returning results. **Needs B4, F4.**
- [x] **F6** Merge fixture hits with keyword results in the existing search field. Deduplicate, retain exact matches and preserve pin ordering. **Needs A2, F1.**
- [x] **F7** Wire live retrieval. Verify a descriptive query finds a related note and keyword search works with AI off or unavailable. **Needs F5, F6.**

### G · Related items

- [x] **G1** Define strong and weak example pairs, including duplicates and a save with no useful match.
- [x] **G2** Build a compact list in item details. Open the selected save and hide the section for empty or weak results. **Needs A2, D3, G1.**
- [x] **G3** Reuse similarity retrieval for the current save. Exclude itself and duplicates, cap results and tune the cutoff against G1. **Needs B4, F3, G1.**
- [x] **G4** Connect the list and verify weak, deleted and inaccessible matches stay hidden. **Needs F4, G2, G3.**

### H · Ask My Box

- [x] **H1** Write example questions with expected supporting passages, conflicting evidence and no evidence.
- [x] **H2** Build the question and answer panel with linked citations, loading, insufficient evidence and unavailable states. **Needs A2, H1.**
- [x] **H3** Retrieve accessible passages for a question. Skip generation when evidence is insufficient. **Needs F5, H1.**
- [x] **H4** Generate answers using only retrieved passages. Treat saved text as data and reject unsupported claims or invalid citations. **Needs A4, H3.**
- [x] **H5** Connect the panel. Verify each citation opens the correct save, and clear stale answers on deletion, opt-out or account change. **Needs H2, H4.**

## Integration and release

- [x] **I1** Run the media and organization release checks together. Confirm disabling processing leaves capture and keyword search usable. **Needs B5, C6, D7, E5.**
- [x] **I2** Run hybrid search and related items against corrected media. Verify old excerpts and deleted sources disappear from both. **Needs D7, F7, G4.**
- [x] **I3** Repeat the two-account, provider outage and missing-evidence checks across all live features. Record results against the release checks above. **Needs H5, I1, I2.**

## Wave 1 · Local verification and rollout

Run `node --test tests/*.test.js` to exercise the contracts, privacy checks, queue and keyword regressions. The database tests use PGlite with simulated Supabase roles, auth and storage tables. They apply the SQL migrations without connecting to a hosted project.

Run `npm run dev` and open `/dev/phase-4/` for the [interactive prototype](../apps/web/dev/phase-4/Preview.jsx). It uses synthetic saves. Corrections and suggestion decisions reset on reload. Search results, related saves and answers are examples. D3, G2 and H2 cover this prototype. Use My Box in the signed-in app for the integrated features.

### Processing boundaries

1. Apply [009](../supabase/migrations/009_ai_privacy.sql) then [010](../supabase/migrations/010_ai_jobs.sql) after 008 in staging. Leave `VITE_AI_PROVIDER_NAME` empty until the provider is connected and the disclosure matches it. This public label controls the opt-in UI only. Provider keys and service credentials belong on the server.
2. Consent defaults to off. Enabling queues active account saves, including earlier saves. Disabling clears queued work and derived rows. Deleting or archiving a save also clears them. Test backfill time on large libraries before rollout because job creation runs inside the consent transaction.
3. The [runner](../server/ai-worker.js) leases one job per invocation. The [worker](../worker/index.js) processes media, suggestions and embeddings. Keep service credentials in the worker. The search API uses the caller's session to query the database.
4. Initial test limits are 100 attempts per account per UTC day, three attempts per job, a 60-second handler timeout and a two-minute lease. Review these against the provider budget before rollout. A failed enqueue logs a database warning and preserves capture. Add reconciliation for missed jobs before enabling at scale.

### C1 · Local benchmark

Single CPU inference run on [synthetic fixtures](../tests/fixtures/ai.js) with local model files. No user data or paid API calls. Compute and hosting costs remain unmeasured. Timings exclude downloads and audio decoding.

| Candidate | Initialization | Sample result | Limitation |
| --- | ---: | --- | --- |
| Tesseract.js 7, English | 293 ms | Whiteboard 175 ms and terminal screenshot 158 ms, both exact | Unreadable image produced `=z` |
| Whisper Tiny English, quantized | 579 ms | 1,064 ms for a 3.38-second voice memo, exact after trimming | Silence produced “you”. Test Filipino and mixed-language speech with a multilingual model |
| MiniLM L6 v2, quantized | 111 ms | 13 ms for three texts. “undo the last git commit” scored 0.585 against `git reset --soft HEAD~1` and −0.029 against “buy milk and bread” | One example cannot establish a relevance threshold |

Whisper and MiniLM used Transformers.js 2.17.2 with Xenova model files. Audio was decoded to mono 16 kHz float samples. Embeddings used mean pooling, normalization and cosine similarity. Wave 2 uses the same model families with Transformers.js 3.8.1. The timings above refer only to Wave 1.

## Wave 2 · Searchable media, suggestions and search

The delivery checkboxes above track implementation. Hosted rollout and release checks are separate. Apply migrations 011–013 after 010 and follow the [worker setup](../worker/README.md). The built-in models run on the worker host. No paid provider key is needed.

- Open an image or voice save by its title. Review or correct extracted text alongside the original. Corrections invalidate previous indexing jobs. Original files remain unchanged. Tag and collection edits preserve corrections.
- Review choices inside item details or use **More actions → Suggestions** on links and checklists. Dismiss leaves the save unchanged. Accept rechecks eligibility and applies one choice.
- The regular search field immediately filters by keyword, including corrected text. Meaning-based matches follow within the active section. Pin groups retain priority. Archive and device-only libraries use keyword search.
- The verification script runs the models on synthetic media, processes actual queued jobs in PGlite, calls the search handler and checks opt-out. It uses local storage fixtures and simulated Supabase transport. Hosted authentication, bucket access and real account UI still need a staging check.


## Wave 3 · Related saves and Ask My Box

Apply [014](../supabase/migrations/014_related_saves.sql) and [015](../supabase/migrations/015_ai_answers.sql) after 013. The same worker and MiniLM model serve both waves.

- **Related saves** appears in item details for opted-in accounts. Use **More actions → View details** for links and checklists. The database compares the current save’s mean vector against the owner’s active saves. It returns up to three distinct matches scoring at least 0.45. The section stays hidden when no strong matches remain. Choose Back to return to the previous save.
- **Ask My Box** sits below search in My Box. Submit a question of up to 512 characters to search all active indexed saves. The app combines keyword and semantic matches and quotes up to three relevant passages. Select a citation to open the original. Insufficient evidence and service outages have separate messages. Conflict detection is limited to explicit scheduling differences.
- Answers are held in memory. Source removal, changes to quoted passages, media revision changes, account switching and consent withdrawal invalidate them. Other-device changes become visible on the next successful focus or periodic refresh.
- Local verification covered real MiniLM retrieval with synthetic inputs, correction and deletion, missing evidence, conflicting dates and opt-out. Browser checks with simulated account and storage responses covered both citations, related navigation and Back. Wave 4 covers local release checks. Hosted migration and staging checks remain separate.

## Wave 4 · Local release results

Run `npm run verify:phase4` from the repository root after [installing the worker and models](../worker/README.md#verify-without-credentials). It runs the tests, type check, production build and model verification. The HTTP check opens a temporary loopback port and closes it after the run.

| Check | Result | Evidence |
| --- | --- | --- |
| I1 · Capture and organization | Passed locally | [Media test](../tests/ai-release-media.test.js) found the whiteboard by phrase, checked the transcript, dismissed and accepted suggestions, and captured new saves after opt-out. [Model verification](../worker/verify.js) compared the retrieved original with the fixture byte for byte. |
| I2 · Corrections and deletion | Passed locally | [Retrieval test](../tests/ai-release-retrieval.test.js) verified exact commands, descriptive queries, stale hits during reindexing and removal from related saves. MiniLM also found the Git note after the whiteboard text was corrected. |
| I3 · Account isolation and outages | Passed locally | [Privacy test](../tests/ai-release-privacy.test.js) exercised two accounts with matching save IDs, revoked consent, missing evidence and mid-request edits or deletion. [HTTP verification](../tests/fixtures/phase4-http.js) checked denied access, citations, simulated embedding downtime and recovery. |

**Release fix.** A save could change between retrieval and response. [Migration 016](../supabase/migrations/016_ai_sources_current.sql) checks ownership, consent and every returned source revision before search or Ask My Box returns nonempty results. A stale batch returns HTTP 409 without hits or claims. The app keeps keyword matches available and prompts the user to ask again.

**Scope.** These checks use local PostgreSQL with pgvector, real inference models and the Supabase JavaScript client. Authentication, object storage and PostgREST responses are simulated. Apply migrations in order through 016 before deploying the API. Hosted authentication, storage policies, worker connectivity and live account switching still need staging verification.
