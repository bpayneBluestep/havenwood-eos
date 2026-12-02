# Keep meeting setup buttons aligned

**Type:** bug fix
**Component:** TenK GitSite
**Status:** in progress

## Summary

Keep the start and past-meeting buttons in the same positions for tactical and private meeting types.

## Root cause

The private meeting helper text was a flex item beside the buttons. It forced the past-meeting button onto a new row.

## Approach

- [x] Group the start button and its helper text.
- [x] Keep the past-meeting button beside the start button at all viewport widths.
- [ ] Build the app and publish the change.

## Verification

Run the production build. Check the desktop and mobile layouts with tactical and private meeting types selected.
