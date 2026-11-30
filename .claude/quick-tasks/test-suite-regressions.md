# Quick task: Fix TenK test suite regressions

**Type:** bug fix
**Component:** TenK GitSite
**Tracking:** none
**Status:** done <!-- in progress | published, not verified | done -->

## Summary

Fix the failing TenK tests and any source errors they expose.

## Root cause

Recent UI changes left test fixtures and selectors on older interfaces. The new team assignment field and Vision target editor also assume complete API data, so older or partial responses can throw at runtime.

## Approach

- [x] [CODE] Make team labels and Vision plan targets safe when optional or legacy data is missing.
- [x] [CODE] Update stale tests for the current meeting template editor, profile save payload, headline link label, and Vision target controls.
- [x] [CODE] Fix the meeting scheduling and remaining browser test failures against the current UI behavior.
- [x] [CODE] Run the full test suite and production build; resolve all failures.

**Sources:** TenK source and Vitest output. No BlueStep platform APIs are changed.

## Verification

Run `npm test` and `npm run build` in the TenK GitSite checkout. Check that both commands pass.

## Notes

Initial test result: 423 passed, 32 failed, across 5 test files; one uncaught error. Failures included missing team settings in `teamOptionName`, missing `targets` in older Vision data, stale meeting-template and Open Link selectors, and profile save expectations that omit initials.

Final verification: 454 tests passed across 55 files. `npm run build` completed. The schedule tests now set the required meeting start time. The plan editor test now checks the default Revenue targets for both plan horizons.
