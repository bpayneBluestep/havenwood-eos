# Meeting conclusion wave and rating response

**Type:** bug fix and small change
**Component:** TenK GitSite
**Tracking:** none
**Status:** published, not verified

## Summary

Show the saved headline link label, add an animated meeting-conclusion image, and select a rating before the save request returns.

## Root cause

Headline rows use a fixed `Open Link` label while the detail view uses the saved label. Meeting ratings only update after the server returns the full session, so the selected state waits on network latency.

## Approach

- [x] [CODE] Use the saved source label on permanent and new headline links, with the existing fallback for blank or legacy labels.
- [x] [CODE] Add the edited no-title image to the conclusion section and animate its pop-in and gentle wave motion.
- [x] [CODE] Optimistically update the signed-in participant's rating, then restore the old value if the save fails.
- [x] [CODE] Update the README and build the SPA.

**Sources:** `app/src/routes/Headlines.tsx`, `app/src/api.ts`, `app/src/meetings/LiveMeetings.tsx`, `app/src/meetings/live.css`, and `README.md`. No BlueStep endpoint or platform change is required.

## Verification

The production SPA build passes, and `git diff --check` passes. No tests were run. The live Headlines page now serves the new bundle and shows its saved custom link label. The meeting image animation and rating behavior were not exercised in a live session. Check those behaviors after deployment.

## Notes

ImageGen removed the title and subtitle from the supplied image. The optimized project asset is `app/src/meetings/michael-wave.jpg`.

