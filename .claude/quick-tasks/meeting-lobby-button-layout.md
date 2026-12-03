# Keep meeting setup buttons aligned

**Type:** bug fix
**Component:** TenK GitSite
**Status:** published, not verified

## Summary

Keep the start and past-meeting buttons in the same positions for tactical and private meeting types.

## Root cause

The private meeting helper text was a flex item beside the buttons. It forced the past-meeting button onto a new row.

## Approach

- [x] Group the start button and its helper text.
- [x] Keep the past-meeting button beside the start button at all viewport widths.
- [x] Center the buttons vertically with the meeting selectors.
- [x] Build the app and publish the change.

## Verification

The production build passed. The live Meetings page shows both tactical buttons on one row. A live session disabled the meeting-type selector, so the private layout and mobile layout still need a visual check.
