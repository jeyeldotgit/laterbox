# Web TypeScript migration

The application and Phase 4 prototype entry points use TypeScript. `App.tsx` and `routes.tsx` already use TypeScript. `services/api.ts` owns the Fastify request and response contracts. The Supabase client in `services/supabase.ts` types the AI RPC arguments and results used for media, related saves, and suggestions.

## Incremental conversion

| Area | Remaining JavaScript |
| --- | --- |
| Views | `pages/*.jsx`, `components/**/*.jsx`, and `dev/phase-4/Preview.jsx` |
| View support | `hooks/*.js`, `utils/**/*.js`, and `components/library/navigationMotion.js` |
| Feature data and browser integrations | `services/library.js` (device storage and Supabase library data), `services/attachments.js` (file preparation and Supabase Storage), `services/onboarding.js` and `services/settings.js` (Supabase profile data), and `services/extension.js` (browser events and library delegation) |

Convert the remaining feature services alongside their view and data types. The workspace permits JavaScript imports during these migrations. The extension scripts and share worker remain browser JavaScript entry points.

## Verification

From the repository root, build the shared packages before typechecking. The web build compiles the shared packages and produces the extension ZIP.

```sh
npm run build:packages
npm run typecheck -w @laterbox/web
npm run build -w @laterbox/web
node --test tests/capture.test.js tests/share-worker.test.js tests/extension.test.js tests/navigation.test.js
```

The E4 browser smoke check used Chromium and synthetic data. It covered `/local`, the signed-out `/box` redirect, mocked Supabase email sign-in, extension capture review, and a multipart share POST through the service worker. Hosted authentication remains part of staging verification.
