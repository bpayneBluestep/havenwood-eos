# Private meeting Issues parity and sharing

**Type:** small change
**Component:** TenK SPA and Traction Maestro endpoint
**Tracking:** none
**Status:** published, not verified <!-- in progress | published, not verified | done -->

## Summary

Use the tactical Issues section in private meetings, with optional cross-team display for the same issue record.

## Approach

- [x] [CODE] Reuse the tactical Issues section for private meeting scope, using only that meeting date's issues and attendees.
- [x] [CODE] Add an optional display-team picker to private meeting issue create/edit; unchecked teams keep the issue private.
- [x] [CODE] Allow explicit private-issue mappings in team issue lists as read-only rows; remove meeting ID, date, origin and attendee details from those projections.
- [x] [CODE] Keep edits and issue actions behind the existing meeting attendee and source-team checks.
- [x] [CODE] Update endpoint and SPA documentation.

**Sources:** `bluestep-reference/bsjs-development.md`, `reference/script-permission-checks.md`, `reference/staff-query-permission-gating.md`; `scripts/issueModel.ts`, `scripts/app.ts`, `declarations/index.d.ts`; `app/src/routes/Meeting.tsx`, `Issues.tsx`, `components/IssueTeamPicker.tsx`.

## Verification

The SPA build passed. The endpoint build and live commit check passed. Josh Gardner should confirm the attendee controls and ask a target-team user who is not invited to confirm that the issue appears read-only without meeting details. That account check is still pending.

## Notes

Reuse the existing `eosIssues` record and `assignedTeamIds` field. Do not create copies or expose meeting context to receiving teams. The live endpoint is `e4d7e863b2b01bc426ea34c95c8ba3ee9066541c`; GitSite deploys from `main`.
