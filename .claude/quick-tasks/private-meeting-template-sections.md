# Private meeting template sections

**Type:** bug fix
**Component:** TenK GitSite
**Status:** published

## Summary

Show working private Headlines, Action Items, Scorecard, and Issues tools in the live meeting section for each matching template agenda item.

## Root cause

Private live meeting sections showed only the agenda prompt. The attendee-only follow-up tools appeared below the live agenda in a collapsed list. Some private template sections use a generic notes kind with a custom label, so matching only by kind did not select the right tools.

## Approach

- [x] Show private Headlines, Action Items, and Issues tools in their matching live sections.
- [x] Show the Tactical Scorecard component in a private meeting Scorecard section.
- [x] Keep private follow-up records scoped to the selected meeting date.
- [x] Match private sections by both kind and label.
- [x] Remove the obsolete follow-ups accordion.
- [x] Build and publish the SPA.

## Verification

The production build and TypeScript check pass. No tests were run. The live page shows the private Headlines controls and no follow-ups accordion.
