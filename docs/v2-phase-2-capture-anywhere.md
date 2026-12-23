# Laterbox v2 · Phase 2 · Capture anywhere

[Previous · Save anything](v2-phase-1-save-anything.md) · [Next · Come back later](v2-phase-3-come-back-later.md)

**Goal** — Save something from the app or page where the user found it. Reuse the Phase 1 composer, storage and collection defaults across entry points.

## Delivery order

- [x] **Browser extension.** Keep quick link saving. Add a “Save to Laterbox” context action for selected text and images. Save selected text as a note with its source URL. Let users review a screenshot before saving it.
- [x] **Mobile capture.** Make Laterbox installable as a PWA. Receive shared URLs, text and images on supported devices. Keep paste and the file picker available everywhere.
- [x] **Files.** Start with PDFs and a filename, size and open action. Reuse private storage and device import. Show supported formats and size limits before upload.
- [x] **Voice memos.** Request microphone access only when recording starts. Provide stop, playback, discard and save. Show duration on the card.

## Keep capture simple

Keep Add as the only main action. Extend Image into an attachment picker when files arrive. Keep attachment, checklist, microphone and tag actions together in the capture toolbar. Open incoming shares as drafts with an explicit destination. Never switch a device-only save to account storage silently.

## Release checks

- [ ] A designer saves a screenshot from the extension and finds it in the intended collection.
- [ ] A student shares a PDF and records a voice memo. Both open again after reload.
- [ ] Permission denial, unsupported sharing and interrupted uploads each leave a usable fallback or retry path. Retries create only one item.

## Implementation and rollout

- Apply [migration 006](../supabase/migrations/006_capture_anywhere.sql) after 005 before using PDFs and voice memos with signed-in accounts. The existing private bucket retains its owner policies. Each file is limited to 10 MB.
- Use `npm run build` with `VITE_LATERBOX_URL` set to the deployed web origin. Reload the unpacked extension or install the rebuilt ZIP. The updated extension uses context menus and runs an image reader only on a user-selected page.
- Right-click selected text or an image and choose **Save to Laterbox**. Right-click the page for **Save screenshot to Laterbox**. The screenshot covers the visible tab. If an image cannot be read directly, review the visible crop or save its URL.
- Install from **Settings → App & extension** over HTTPS or localhost. System sharing depends on browser and OS support. The share worker handles only multipart POSTs to `/capture`. It stages a draft locally, removes it on read and prunes unopened shares older than ten minutes on subsequent shares.
- New captures prompt for a destination, then open the existing Add dialog. Device-only content stays local unless imported. The toolbar shortcut continues to save the current link.
- **Living Box × Quick Capture** opens a centered composer on desktop and a bottom sheet on phones. Choose the destination in the header. Link annotations and file captions appear with the preview.
- **Keep adding** starts on and remembers the device preference. A successful save animates the item into the box, clears the draft and keeps the collection selected. Undo removes the latest save without clearing the next draft. Edits and incoming shares finish after one save. Reduced motion skips the flight.
- **Add → Attach** accepts a single JPEG, PNG, WebP or PDF. **Add → Record voice memo** requests microphone access on demand. Stop to preview, discard or save.

## Verification

Chromium checks covered narrow and desktop layouts, a PDF shared by multipart POST, a simulated microphone, permission denial, persisted playback, and selected text and image fixtures sent through the unpacked extension bridge. Simulated upload failure and a lost insert response left three records and three files after retries. Migration 006 was tested in local PostgreSQL with stand-in storage and auth tables.

After migration 006, signed-in checks on hosted Supabase covered all six item types. A test PDF and a WebM memo recorded from a synthetic tone survived reload. The PDF was retrieved and the memo played through to the end. A multipart share through the service worker opened Quick Capture, allowed account and collection selection, and persisted after reload. Tests also covered duplicate links, tags, search, filters, checklist progress, caption edits, favorites, archive and restore.

The mobile Collections sheet was checked at widths of 320, 375, 430 and 768 pixels. The grid scrolls independently of the New collection button. Counts exclude archived items.

Before release, verify the native extension context menu and screenshot capture with an account, install and share from a physical phone, test microphone permissions on hardware and check attachment isolation between two accounts.
