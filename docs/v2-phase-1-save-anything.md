# Laterbox v2 · Phase 1 · Save anything

**Direction** — Personal Inbox. Capture something while it's on your mind and decide where it belongs later.

**Status** — Core flows verified against hosted Supabase with one signed-in account. Start with links, standalone notes, images and checklists. Smart Paste helps create those four types. Code snippets can live in plain text until there's a clear need for a dedicated editor.

[Phase 2 · Capture anywhere](v2-phase-2-capture-anywhere.md) · [Phase 3 · Come back later](v2-phase-3-come-back-later.md) · [Phase 4 · Make sense of everything](v2-phase-4-make-sense-of-everything.md)

## Rollout

Apply [migration 005](../supabase/migrations/005_personal_inbox.sql) after migrations 001–004 before enabling account saves. It adds bookmark timestamps, the items table and the private inbox-images bucket. The web app accepts one JPEG, PNG or WebP up to 10 MB per item. Existing bookmark exports cover links only.

## Signed-in verification

The local web build used hosted Supabase after migration 005. Two tabs shared one account. Both test collections and their contents were removed. My Box returned to its original three links.

- [x] Paste a URL, check its preview, add an annotation, reject a duplicate and toggle read status.
- [x] Save a PNG with a caption and a separate note in one collection. Verify thumbnail and original after reload, then replace the image and verify the new dimensions in another tab.
- [x] Search by tag, note body, caption, filename, annotation and a checklist row outside the card preview. Check all type filters, read filters and sort orders.
- [x] Favorite, archive, restore and edit a note. Verify changes after reload.
- [x] Import two separate notes with identical text, a checklist and a pasted image twice from two tabs. Verify four cloud items remain, including the photo after deleting the device copies.
- [x] Check the Add dialog and visible Save button at 320 × 420 in the browser.

Owner isolation passed in local PostgreSQL with stand-in auth and storage tables. A second hosted account is still needed for live isolation verification. The browser checks did not verify physical storage object removal, interrupted uploads, the installed extension or a physical phone keyboard.

## One way in

Keep My Box, Favorites, Archive, collections and the existing desktop and mobile Add positions. Rename “Add link” to “Add”. Open the existing dialog directly into a focused multiline field. Skip the type picker.

```text
Add to My Box                              ×

┌──────────────────────────────────────────┐
│ Write a note or paste a link…            │
│                                          │
└──────────────────────────────────────────┘
[Image]  [Checklist]              [More ▾]

                                  [Save]
```

Typing is enough to create a note. Image opens the device picker. Checklist turns the current lines into rows. More reveals collection and tags, plus a caption for images or the existing annotation for links. Show the current collection in the heading when applicable. Preserve the user's default collection and allow clearing it. Never require a title or organization step.

Use the same layout on mobile. Keep Save reachable above the keyboard, allow the body to scroll and label every control for keyboard and screen reader users. Enter adds a line or checklist row. Cmd/Ctrl+Enter saves. Disable Save for empty drafts and during submission. Keep the draft on failure and confirm before discarding changes.

## Smart Paste

Handle a user paste inside the empty composer. Use local rules in this order. Show a preview and wait for Save.

| Input | Result | User control |
| --- | --- | --- |
| One supported image from the clipboard or picker | Image preview | Replace or remove |
| A single web address such as example.com | Existing link preview | Keep as note |
| Two or more lines beginning with bullets, numbered markers or task boxes | Note with “Make checklist” suggestion | Accept or ignore |
| Everything else, including code, multiple URLs or text containing a URL | Plain text note with line breaks preserved | Choose Checklist manually |

Apply the same URL rule to a typed address when the user finishes entering it. Require the entire trimmed value to be a single address before calling the existing URL normalizer. Fetch metadata only for a recognized link. Keep explicit choices until the draft is cleared. Never replace existing text with a pasted image or silently drop extra files. Explain the one-image limit. Leave paste in search, tags, captions and existing notes alone.

## One library

Keep the grid and list. Reuse the card frame, star, tags, collection and edit/archive/delete actions. Only the preview and primary interaction vary.

| Item | Card | Open or interact |
| --- | --- | --- |
| Link | Current site preview and optional annotation | Open original URL, retain auto-read setting |
| Note | First nonempty line and a short excerpt | Read or edit the full plain text |
| Image | Thumbnail and optional caption | View full image and edit caption |
| Checklist | First few rows and completed count | Toggle a row directly or open the full list |

Keep read/unread and Surprise Me scoped to links initially. Completing a checklist leaves it visible until archived. Put type selection inside the existing filter control alongside read status. Show which filter is active and let users clear it. Search across titles, tags, link metadata, annotations, note bodies, captions and checklist rows. Use first line, caption or filename as a safe alphabetical sort fallback.

## Delivery order

- [x] **Preserve existing saves.** Introduce a shared item model with stable ID, type, creation time, owner where applicable, collection, tags, favorite and archive state. Read old bookmarks as links. Keep link annotations separate from standalone note bodies.
- [x] **Ship text first.** Adapt LibraryDialog and LinkForm into a shared composer. Keep LinkPreview for links. Add notes, URL detection, mixed cards, search and filters together.
- [x] **Add checklists.** Store ordered rows with stable IDs, text and checked state. Support add, edit, remove and toggle. Preserve original pasted text for undo before saving.
- [x] **Add images.** Start with one JPEG, PNG or WebP per item from picker, paste or drop. Validate type and size before saving. Generate thumbnails. Handle storage limits, interrupted uploads, retry and removal.
- [ ] **Check compatibility.** Update empty states, onboarding copy and accessible labels. Test both layouts, both storage modes, the extension and device import before rollout.

### Storage and migration

Keep the current bookmarks table and extension write path for links during rollout. Store new types in a companion items table with owner-scoped access and merge both sources in the library service. Use type and ID for identity across sources. Order by creation time with a stable tie-breaker. Backfill missing device IDs once and preserve legacy ordering.

Update useLibrary, Workspace import checks and device persistence together. URL deduplication applies only to links. Give new items a persistent import ID so retries skip successful imports without merging two notes with identical text. Keep device originals until account writes and uploads succeed.

Keep device image blobs in IndexedDB and account images in private Supabase Storage. Store references in item records. Clean up failed uploads and deleted objects. Device-only saves stay on the device until the user chooses import.

## Release checks

- [ ] An existing user can still paste a URL, save, open and annotate it without selecting a type. Existing collections, favorites and archives survive migration.
- [x] A photo and a standalone note in one collection survive reload and can be found by caption or note text.
- [x] A developer pastes a multiline snippet containing a URL. It stays intact as a note.
- [x] A shopper converts a grocery list, checks two rows, reloads and sees the same progress.
- [ ] Verify that a second signed-in account cannot access the first account’s photo.
- [ ] Test the Add flow on a narrow phone with the keyboard open and on desktop using only the keyboard.
