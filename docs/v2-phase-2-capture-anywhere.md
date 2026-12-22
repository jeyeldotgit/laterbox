# Laterbox v2 · Phase 2 · Capture anywhere

[Previous · Save anything](v2-phase-1-save-anything.md) · [Next · Come back later](v2-phase-3-come-back-later.md)

**Goal** — Save something from the app or page where the user found it. Reuse the Phase 1 composer, storage and collection defaults across entry points.

## Delivery order

- [ ] **Browser extension.** Keep quick link saving. Add a “Save to Laterbox” context action for selected text and images. Save selected text as a note with its source URL. Let users review a screenshot before saving it.
- [ ] **Mobile capture.** Make Laterbox installable as a PWA. Receive shared URLs, text and images on supported devices. Keep paste and the file picker available everywhere.
- [ ] **Files.** Start with PDFs and a filename, size and open action. Reuse private storage and device import. Show supported formats and size limits before upload.
- [ ] **Voice memos.** Request microphone access only when recording starts. Provide stop, playback, discard and save. Show duration on the card.

## Keep capture simple

Keep Add as the only main action. Extend Image into an attachment picker when files arrive. Put recording under More. Open incoming shares as drafts with an explicit destination. Never switch a device-only save to account storage silently.

## Release checks

- [ ] A designer saves a screenshot from the extension and finds it in the intended collection.
- [ ] A student shares a PDF and records a voice memo. Both open again after reload.
- [ ] Permission denial, unsupported sharing and interrupted uploads each leave a usable fallback or retry path. Retries create only one item.
