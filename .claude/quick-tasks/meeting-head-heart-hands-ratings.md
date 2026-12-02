# Quick task: Add Head / Heart / Hands ratings

**Type:** small change
**Component:** Traction Maestro endpoint and Havenwood EOS SPA
**Tracking:** none
**Status:** published, not verified <!-- in progress | published, not verified | done -->

## Summary

Add color-coded 1–5 Head, Heart, and Hands ratings with a note for each attendee and meeting date.

## Approach

- [x] [CODE] Save each attendee's check-in in a separate internal meeting row, scoped to the exact occurrence and attendee.
- [x] [CODE] Show the check-in in private meeting sessions, allow past-date entries for one-time meetings, and display attendee history read-only to others.
- [x] [CODE] Keep check-in rows out of meeting lists and archives. Update endpoint and SPA documentation.

**Sources:** `BlueStep/AGENTS.md`, `bluestep-reference/bsjs-development.md`, existing private meeting occurrence access checks, existing internal `eosMeetings` rows, and the scorecard green/red/amber palette.

## Verification

The SPA build passed. The endpoint compiled and published with no errors. Check that ratings save to the selected date, that a second attendee can see the check-in but cannot edit it, that each attendee can edit only their own values, and that a non-attendee cannot read or save check-ins. The current browser account is the meeting host; a developer or client must run the second-attendee and non-attendee checks with separate accounts.

## Notes

No new fields or imports are needed. Ratings use 1–2 red, 3 amber, and 4–5 green. The check-in date field supports backfill for one-time meetings.
