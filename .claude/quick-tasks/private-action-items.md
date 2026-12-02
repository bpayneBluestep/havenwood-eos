# Private meeting Action Items

## Request

Build the private meeting Action Items section like the Tactical Action Items section.

## Implementation

- Add Action Item opens the full action item editor with owner, due date, notes, and recurrence fields.
- Reuse the Tactical row, including completion, overdue state, recurrence, details, and edit controls.
- Add Date and Name sorting, Team and Mine filters, Overdue filter, and a Show done control.
- Keep every create and edit scoped to the current private meeting date. Do not expose private items in the Tactical list.

## Check and release

- Build the SPA and check the diff.
- Publish the built site to the production GitSite.
