# Laterbox v2 · Phase 3 · Come back later

[Previous · Capture anywhere](v2-phase-2-capture-anywhere.md) · [Next · Make sense of everything](v2-phase-4-make-sense-of-everything.md)

**Goal** — Help users return to a specific save at the right time or discover something they forgot.

## Delivery order

- [x] **Reminders and snooze.** Offer tomorrow, this weekend or a custom date and time from item actions. Show the resolved local time. Let users reschedule, dismiss or cancel.
- [x] **Pins.** Keep chosen items at the top of their current view while respecting search and filters.
- [x] **Daily Box.** Offer up to three active items, starting with due reminders and filling remaining spots with older saves. Avoid repeating recently dismissed picks. Keep all due items accessible independently.
- [x] **Time Capsule.** Occasionally include an older item with its saved date. Skip this when history is too short.
- [x] **Quick access.** Add a shortcut to capture or open today's picks. Explore widgets only on supported platforms.

## Keep My Box familiar

Show a compact, collapsible section only when there is something to revisit. Keep the library underneath. Start with in-app reminders on open. Explain that device-only reminders appear on that device. Offer background notifications separately when supported and explicitly enabled.

## Release checks

- [x] A student schedules a note before a quiz, snoozes it and sees it again at the new time.
- [x] Archived or deleted items stop appearing in reminders and picks. Completed checklists stay out of suggested picks.
- [x] Due items remain reachable with notifications off. Test time zone changes, empty libraries and more than three due reminders.

## Reminders and snooze rollout

Apply [migration 007](../supabase/migrations/007_reminders.sql) after 006 for signed-in libraries. Each bookmark or item stores one optional reminder instant. Device-only reminders stay local unless the item is imported into an account.

Choose **More actions → Remind me** on an active save. Tomorrow and This weekend use 9 AM local time. The weekend preset picks the next Saturday or Sunday morning, including today if it is still before 9 AM. Custom times use the current device time zone. Traveling changes the displayed time while preserving the scheduled instant.

**Due now** in My Box lists all active due reminders, independent of search and filters. Snooze defaults to one hour. Dismiss and Cancel reminder clear the reminder and keep the item. Archiving hides reminders until the item is restored. No background notification permission is required.

## Pins rollout

Apply [migration 008](../supabase/migrations/008_pins.sql) after 007 for signed-in libraries. Choose **More actions → Pin to top** or **Unpin** in Grid or Shelf. A pin follows the item across My Box, Favorites, collections and Archive. Search and filters apply first, then pinned matches appear above other matches. Each group follows the selected sort order. Pinning leaves favorites and reminders unchanged.

## Daily Box and Time Capsule

Daily Box shows up to three picks above the library. Due reminders come first. The remaining slots rotate among active saves from before today, excluding future reminders and finished checklists. Picks refresh at local midnight. Expand **Due now** for the full list, including reminders omitted from suggestions.

Use × to hide a pick for seven days. This preference is stored on the device separately for each account and the device-only library. Hiding a pick leaves its reminder intact. A newly scheduled reminder can bring the item back sooner.

Every third local calendar day, Time Capsule uses one available suggestion slot for a save at least 30 calendar days old. It displays the original save date. These features require no additional database migration.

## Quick access

In the library, press **Alt + Shift + A** for Quick Capture or **Alt + Shift + B** for Daily Box. The shortcuts pause while typing or using a dialog or popover. On supported devices, long-press or right-click the installed app icon to launch either shortcut. The app uses the current account when signed in and the device library otherwise. The installed app menu depends on browser and OS support.
