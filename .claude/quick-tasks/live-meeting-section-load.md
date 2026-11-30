# Quick task: Load live meeting sections without waits

**Type:** performance improvement
**Component:** TenK GitSite
**Tracking:** none
**Status:** done <!-- in progress | published, not verified | done -->

## Summary

Keep the host meeting's team sections mounted and preload their data when the live meeting opens.

## Root cause

The shared review data fetch depends on the active section. Each section change starts a new request. Section-specific lists also unmount when the host moves to another section, which discards their loaded data.

## Approach

- [x] [CODE] Keep meeting review data stable across section changes and render inactive sections hidden, so their data loads concurrently and stays ready.
- [x] [CODE] Keep IDS and Vision mounted for team meetings. Poll only the active section after the initial preload. Keep private meetings limited to their current data.
- [x] [CODE] Add regression tests for data loading and retention across meeting section changes.
- [x] [CODE] Run the relevant tests, full test suite, and production build.

**Sources:** `app/src/meetings/LiveMeetings.tsx`, `app/src/meetings/LiveSectionContext.ts`, `app/src/routes/L10.tsx`, `app/src/routes/Issues.tsx`, `app/src/routes/Scorecard.tsx`, `app/src/routes/Rocks.tsx`, `app/src/routes/Headlines.tsx`, and `app/src/routes/Todos.tsx`. This change uses the existing API calls and does not change BlueStep platform APIs.

## Verification

The relevant tests, `npm test -- --run --reporter=dot`, `npm run build`, and `git diff --check` passed in the TenK GitSite checkout. Tests confirm that hidden team sections preload, each section stays mounted, only the active section polls, and private meetings do not preload hidden team lists.

## Notes

Team meeting sections preload in parallel and stay mounted. Section changes no longer restart the shared review fetch. Background polling continues only for the active section. Private meetings do not preload hidden lists. The Issues panel uses the meeting's team ID for data reads and writes.

Verification passed: 55 test files, 454 tests, production build, and `git diff --check`. Vite reports an existing warning because the configured build output is the parent of the app root.
