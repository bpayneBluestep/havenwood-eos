# Quick task: Share private meeting headlines with selected teams

**Type:** small change
**Component:** Traction Maestro endpoint and Havenwood EOS SPA
**Tracking:** none
**Status:** published, not verified <!-- in progress | published, not verified | done -->

## Summary

Let meeting attendees select teams that can see a private meeting headline as a read-only headline.

## Root cause

The private meeting headline form hides the team selector. The endpoint rejects team assignments for private headlines and does not return assigned headlines to other teams.

## Approach

- [x] [CODE] Add optional team selection to private headline create and edit forms. Keep the default private.
- [x] [CODE] Return explicitly shared private headlines as read-only projections with meeting fields removed.
- [x] [CODE] Update endpoint and SPA documentation.

**Sources:** `BlueStep/AGENTS.md`, `bluestep-reference/bsjs-development.md`, existing endpoint team-mapping and private issue patterns, existing SPA private issue/action item team selectors.

## Verification

The SPA build passed. The endpoint is live at `f32a7272997d207f0075fa5ce6644e52a3e17a87` with zero build errors, warnings, or type diagnostics. Check that an attendee can select teams, an assigned team member sees the headline as read-only, and a team that was not selected cannot see it. The current browser session is the meeting attendee; a developer or client must run the non-attendee checks with separate accounts.

## Notes

No new platform fields or imports are needed. The existing `assignedTeamIds` field and `itemTeamMapping` capability are used. The live non-attendee check remains pending.
