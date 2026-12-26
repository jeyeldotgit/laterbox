# E1 · Web workspace inventory

This is the handoff for relocating the web app ([#18](https://github.com/jeyeldotgit/laterbox/issues/18)). The target package is `@laterbox/web` under `apps/web`. Keep the browser origin, route URLs, and installation flows stable while the build moves.

## Files to relocate

| Current source | Workspace destination and compatibility |
| --- | --- |
| `index.html`, `main.jsx`, `App.tsx`, `routes.tsx` | Move together to the web workspace root so the HTML entry can still load `/main.jsx` until E4 types it. `App.tsx` sets up Supabase auth, the extension bridge, and the browser router. |
| `components/`, `pages/`, `hooks/`, `services/`, `styles/` | Preserve relative layout. The browser uses React, React DOM, React Router, Supabase JS, PDF.js, and the two Fontsource families. PDF previews use a dynamic module import and a `?url` worker asset. |
| `utils/` | Move browser-consumed helpers with the app. Root API and worker modules and cross-app tests also use selected helpers. Keep existing import paths working through the rollout; B3 owns moving shared pure helpers to `@laterbox/library`. Coordinate with C before moving the API-only `utils/ai/privacy.js`. |
| `dev/phase-4/` | Keep the prototype with the web source. It imports `../../styles/style.css` and mounts under Vite's development mode. Preserve `/dev/phase-4/` when running the workspace dev server. |
| `public/` and `extension/` | Move with the web app. Keep public files served from the origin root. Keep extension source and generated package sibling paths under `extension/`. |
| `vite.config.js` and web TypeScript config | Keep React and Tailwind plugins, Supabase chunk grouping, and JSX/TypeScript resolution. Add a web workspace typecheck covering the moved TypeScript files while E4 handles incremental JS conversion. |

## Browser routes and public assets

- Preserve `/`, `/auth`, `/login`, `/signup`, `/onboarding`, `/extension`, and `/capture`, plus `/box` and `/local` with `settings`, `favorites`, `archive` and `collections/:collectionId` nested beneath both. `/login` and `/signup` redirect to `/auth`. Auth redirects back to `${location.origin}/box` and the router sends unknown paths home.
- The root `vercel.json` rewrite serves the SPA for direct loads under the declared route prefixes. Keep this behavior pending F2 and coordinate build output changes with deployment ownership. During E2, a workspace build must coexist with the existing root launch and Vercel build path.
- Serve `public/manifest.webmanifest`, `public/share-worker.js`, `public/box.svg`, `public/mascot.svg`, and the 192- and 512-pixel icons at their existing URLs. `main.jsx` registers `/share-worker.js` and the manifest sets scope `/`. Its start URL is `/extension`; `/extension?quick=capture` and `/extension?quick=daily` continue to open the account or local library with the appropriate quick action.
- The manifest shares multipart data via `POST /capture`. The service worker caches one draft under the `laterbox-shares` cache and returns a `303` to `/capture?share=…&time=…`. The capture page reads and removes the draft, checks its ten-minute lifetime, and can hand off to `/box` or `/local`. The extension uses `/capture?extension` and the app's `laterbox:capture` event. Preserve the cache name, route strings, readiness markers and events across the move.

## Build and environment handoffs

- Set the web workspace as Vite's source root with output at `apps/web/dist`. Preserve the React and Tailwind plugins, the configured Supabase chunk group, automatic CSS source scanning of app components, and public-asset copying. Resolve Vite's `.env` files from the repository root as recorded in A1. Public web configuration uses `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_AI_PROVIDER_NAME`, and the extension origin flag `VITE_LATERBOX_URL`. Keep the root HTML/build usable until the workspace path and Vercel outputs are ready.
- Current Vite middleware serves preview, search and Ask in both `configureServer` and `configurePreviewServer`. During E2, preserve `/api/preview`, `/api/search` and `/api/ask` through the transitional compatibility path. E3 replaces direct server imports with a proxy to `LATERBOX_API_ORIGIN`, default `http://127.0.0.1:8788`. Keep the browser clients' relative URLs, existing cancellation, and keyword fallback. Include both dev and the Vite preview workflow when checking parity.
- The extension build reads its source and font paths relative to `process.cwd()`. When it runs inside `apps/web`, anchor source, public assets and generated output to the workspace, resolve the installed Fontsource font files and licenses via module resolution so npm hoisting works, and keep the `VITE_LATERBOX_URL` read rooted at the repo. The default extension target stays `http://127.0.0.1:5173`. Keep `@resvg/resvg-js` and `fflate` in the web build dependencies.
- The extension build writes `extension/unpacked/` and `extension/laterbox.zip`. Preserve ZIP generation before both `dev` and Vite production build. `ExtensionOffer.jsx` imports the ZIP through `?url`, which Vite emits as a hashed asset and offers with download name `laterbox.zip`. The unpacked app keeps the generated `config.js`, prefixed `bridge.js`, popup, worker, icon sizes, fonts, and font licenses. Coordinate `.gitignore` changes for moved generated outputs with the workspace owner.

## Verification for E2

1. Build the workspace web app and the existing root entry. Inspect the workspace output for the HTML, public icons, manifest, share worker, PDF worker, CSS, and extension ZIP. Generate the unpacked extension from the workspace with dependencies hoisted at the root.
2. Check direct loads of `/local`, `/capture?extension`, `/extension?quick=capture`, and an account deep link. Verify local capture, settings and library routing, and `/dev/phase-4/` in development. Check the manifest and worker at the same origin and exercise a capture draft for both extension and PWA paths.
3. Keep the root suite green as paths move. `tests/extension.test.js` reads `extension/worker.js` from disk, `tests/share-worker.test.js` reads `public/share-worker.js`, and `tests/navigation.test.js` reads `public/manifest.webmanifest`. `tests/capture.test.js`, `tests/items.test.js`, and other root tests import app helpers. Update those file references with G, or keep compatibility until the corresponding G2 tests are moved.
4. Keep RLS and auth paths on the existing Supabase project and preserve device storage identifiers. `services/library.js` uses `localStorage` and `services/attachments.js` uses IndexedDB; changing the browser origin or storage keys would hide previously saved device data.
