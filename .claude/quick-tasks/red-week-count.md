# Red-week count

Type: Small change
Component: TenK Scorecard and Traction Maestro
Tracking: none
Status: Approved; publication in progress

## Summary

Show the full count of consecutive red weeks. Do not limit the count to three weeks or to the visible date range.

## Findings

The local Scorecard.tsx copy contains the fixed text `3 weeks red`. The local endpoint returns only a Boolean `escalate` value. Its `shouldEscalate` function checks the last three non-empty periods in the supplied cells.

These copies can differ from the live version. The gateway returned no available organizations. Compare current source before implementation.

## Approach

- [x] [CODE] Compare current frontend and endpoint source with the local copies.
- [x] [CODE] Calculate the consecutive red-period count from the full saved score history. Apply the goal for each period. Keep the existing rule for empty periods. Stop at the first scored period that is not red.
- [x] [CODE] Return the count with each measurable. Keep the existing escalation threshold at three periods.
- [x] [CODE] Use the count in the badge and its tooltip. Use the correct period name for the measurable cadence.
- [x] [CODE] Update the affected documentation.

Sources: Local Scorecard.tsx badge; Traction Maestro app.ts functions shouldEscalate and measurableRow; bluestep-reference/SKILL.md and bsjs-development.md. No new platform imports are planned.

## Verification

Check counts of 3, 4, 10, and 100 red weeks. Check a streak longer than the visible date range. Check that a green period stops the count. Check empty periods and historical goal changes. Check that fewer than three red periods do not show the escalation badge. After publication, compare a live badge with its saved score history.

## Release

Implementation and publication have not started. Obtain the current source before editing. Publication requires a separate explicit choice under the project rules.

## Results

471 tests passed. Frontend build passed. Native draft compilation: zero errors and zero warnings. Publication is authorized by the user. Live verification is pending.
