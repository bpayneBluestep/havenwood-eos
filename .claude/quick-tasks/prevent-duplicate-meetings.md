# Prevent duplicate meetings

**Type:** bug fix
**Component:** TenK Meetings and Traction Maestro
**Tracking:** none
**Status:** in progress

## Summary

Prevent TenK from creating another meeting with the same team, meeting type, attendees, and schedule. Reuse an existing private occurrence when starting it now.

## Root cause

The save action always inserts a new series when it receives no ID. It also discards the start time. A new private start creates a series before it requests a live session, so a retry can leave extra series rows.

## Approach

- [x] [CODE] Keep the start time in the existing recurrence data. Check for duplicates before allocating a meeting row.
- [x] [CODE] Give the user a link to the existing meeting after a duplicate save. Reuse an exact private occurrence for a start, and return its existing live session or recap if it already ran.
- [x] [CODE] Prevent overlapping submissions in the same browser and test matching, same-day distinct times, edits, and retries.

**Sources:** BlueStep reference on commit and meeting cache. Component declarations for Relate form reads, record reset, and commit. Existing TenK meeting handlers and tests.

## Verification

On BlueStep, test as regular meeting attendees on one disposable team. Try the same schedule twice, retry a private start, and try two simultaneous requests from separate devices. Confirm that a later time and a different attendee list can still be scheduled. Confirm that a caller removed from a private occurrence gets no link or meeting details. Verify any simultaneous write behavior before production release.

## Local verification

The TenK suite passed 495 tests. The frontend build passed and the matching helper is identical in both copies. Endpoint fixtures confirmed duplicate rejection before an insert, time persistence, privacy of the link, reuse on start, the saved recap, and cancellation handling. The BlueStep component still needs its native build and the two-device staging check. Browser locking covers tabs in one browser. The endpoint checks before writing and has no verified atomic constraint for simultaneous writes from separate devices.
