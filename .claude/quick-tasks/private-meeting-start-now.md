# Start a private meeting now

**Type:** bug fix
**Component:** TenK GitSite
**Status:** in progress

## Summary

Add a start-now action for a selected private meeting type in the Meetings lobby.

## Root cause

The private type selector opened a scheduled meeting form only. The live start action needs a private meeting occurrence ID and date.

## Approach

- [x] Let the user choose attendees for the private meeting.
- [x] Create a one-time occurrence for today and start its live session.
- [x] Open the private meeting page on the new live session; allow retry if start fails after creation.
- [x] Build the SPA and prepare it for publication.

## Verification

The production build and TypeScript check pass. No tests were run. Production deployment is pending push verification.
