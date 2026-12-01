# Private One-on-one meeting type selector

**Type:** bug fix
**Component:** TenK GitSite
**Status:** in progress

## Summary

Make the private One-on-one type selectable from the Meetings lobby and open the attendee-aware setup form.

## Root cause

The lobby filtered its meeting types to team scope. One-on-one is a private type, so it was not available in the selector.

## Approach

- [x] Show private types in the lobby selector.
- [x] Route private type selection to the existing meeting form with that type preselected.
- [x] Keep private meetings out of the team-wide live start action.
- [x] Build and publish the SPA.

## Verification

The production build and TypeScript check pass. No tests were run. Production deployment is pending push verification.
