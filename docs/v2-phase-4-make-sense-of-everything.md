# Laterbox v2 · Phase 4 · Make sense of everything

[Previous · Come back later](v2-phase-3-come-back-later.md) · [Start · Save anything](v2-phase-1-save-anything.md)

**Goal** — Find a save from what the user remembers, even when the title or tags are missing.

## Delivery order

- [ ] **Searchable media.** Extract text from screenshots and transcribe voice memos. Let the user inspect and correct extracted text while preserving the original.
- [ ] **Organization suggestions.** Suggest existing tags and collections. Require acceptance before changing an item.
- [ ] **Semantic search.** Combine meaning-based matches with keyword search. Preserve exact code, filename and URL matches. Show a relevant excerpt for each result.
- [ ] **Related items.** Show a few relevant saves inside item details. Hide the section when matches are weak.
- [ ] **Ask My Box.** Answer questions using accessible saves. Link each claim to its source and say when the library lacks evidence.

## Keep users in control

Use the existing search field and item details. Keep basic capture and keyword search usable without AI. Explain what leaves the device before enabling remote processing. Keep device-only items local unless explicitly imported. Scope derived text and search indexes to the owner and remove stale entries on edits or deletion.

## Release checks

- [ ] A student finds a whiteboard photo by a phrase visible in the image and can inspect the original.
- [ ] A developer finds a command by exact text and a related note by description.
- [ ] A user can decline suggestions, disable processing and still save and search normally.
- [ ] Test missing evidence, provider outages, deleted content and account switching. Answers and results must never expose another user's saves.
