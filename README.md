# havenwood-eos

Static SPA deployable as a BlueStep GitSite, served under `/spa/`.

Source lives in `app/`. The committed build artifact at the repo root
(`index.html` + `assets/`) **is** what GitSite serves — no server build runs.

## Commands

```
npm install
npm run dev        # local dev server
npm run build      # emits index.html + assets/ to the repo root
npm run typecheck
```

## Deploy

Commit the build output and push to `main`. The BlueStep GitSite
(`tenk.bluestep.net`) redeploys on push via webhook.

## Interface behavior

Rocks with milestones calculate status from dates and completion. All complete means Done. An incomplete milestone due before today means Off Track. Other Rocks with milestones are On Track. Rocks without milestones retain manual status. The Rocks list recalculates when the date changes. Milestone due dates have inline Save and Cancel controls and retain failed edits for correction.

Issues show full owner names on the left, optional owner/date sorting, saved importance from 1 (lowest) to 5 (highest), and collapsed details. Drag reordering is available in manual order only. To-Dos support owner/date sorting and an Overdue filter that combines with Team or Mine. Titles open the Notes editor. Read-only To-Dos open a locked detail view. Headlines support author/date sorting and show full note text in a detail dialog. Headline links use the saved button label, or **Open link** when no label is set. Members can set custom avatar initials in My Profile; blank initials use the name-based default throughout TenK.

Scorecard periods run newest first. Cells match headings by period key. Shared action menus render in a portal outside scroll containers, support Escape and arrow keys, and remain within the viewport.

The server status helper is `platform/rockStatus.ts`. Its matching BlueStep endpoint module is `scripts/rockStatus.ts`. Keep these files identical. The endpoint computes status on reads and stores it with milestone writes. Deploy this endpoint update before the frontend.

Run `npm test`, `npm run typecheck`, and `npm run build` before deployment. Browser checks for this change used synthetic data at desktop and mobile widths; these checks do not prove live-user permissions or live write persistence.

## Browser review changes

Issue titles open an editor inside the row. Save sends the original revision; a failed save retains the text. Details are on the right with the Solved action. A toolbar above the list filters by owner and sorts by topic, owner, or creation date. IDS instructions appear next to the heading.

Rocks open with milestones collapsed. Descriptions have a separate expand control. Rock titles open the text editor. Owner, Rock, and milestone rows have distinct left insets.

Scorecard definitions support an optional http/https source link and multiple assigned teams. The source team remains assigned and manages the definition. Assigned-team members can view the shared measurable and enter its scores. All teams use one stored score series. A viewer cannot assign a new team that they cannot access. A source editor can retain existing assignments after their own team access changes. Removing an assignment removes that team's shared access.

Manage sections changes section names and order for the selected team's cadence. The save includes every row revision and rejects stale plans before writes. Section presentation changes do not alter another team's section names or assignments. Shared cells retain a separate source score key so different team calendars write to the same source series.

The pure policy helper is `platform/scorecardModel.ts`; its matching endpoint module is `scripts/scorecardModel.ts`. Keep these identical. This endpoint update adds the `scorecardEditing: 1` bootstrap capability. Publish it before the frontend. Existing native fields carry all new data in the measurable definition JSON; no form or field migration is required.

Issue ranking numbers are dropdown controls in the list. Selecting 1–5 saves immediately with a revision check, without opening the issue. A failed save restores the previous number and shows an error. Read-only issues and the row currently being edited remain locked.

The Issues toolbar has three sort buttons: Importance (highest first), Date (newest first), and Name (owner A–Z). Clicking the active button reverses its order. Unranked issues remain last. Before selecting a sort, the saved manual order and drag controls remain available.

## Independent issue team mappings

Issue dialogs and inline editors use checkboxes for all teams in the caller's accessible team list. A public issue remains one record with one ID, text, importance, solved state, and linked-action list across its mapped teams. The original team can be unchecked; its native containing row is only a storage location. Legacy issues keep their original visibility until saved. No bulk data migration or copies are created.

New mappings must belong to the caller's accessible teams. Existing mappings outside the caller's current access are preserved when the caller saves their visible checkboxes. Public issues need at least one display team. Private meeting issues can have no display teams to stay private. A meeting attendee can select other teams; those teams see the same issue as a read-only row, without the meeting ID, date, origin or attendee details. Only a meeting attendee with source-team access can edit, solve, rank or archive that issue.

Linked To-Dos for public issues are created on the selected mapped team. Private issue actions retain their meeting context. Private meeting Issues reuse the tactical Issues section, scoped to that meeting date and attendee list. The endpoint advertises `issueTeamMapping: 1`. The pure policy helper `platform/issueModel.ts` must match `scripts/issueModel.ts` in the endpoint. Publish the endpoint before this frontend build.

## Cross-team item visibility

The create and edit forms for Rocks, Action Items and Headlines include a display-team assignment. New team items default to the selected team. For private meeting items, leave all teams unchecked to keep the item private. Users can add teams in their accessible team list. The assignment controls do not move the source record or grant edit rights. Issues keep their existing team mapping control. Scorecard measurable assignments continue to share one definition and score series.

The endpoint stores `assignedTeamIds` in the existing item JSON. Records without this list use their source team as the legacy default. The selected team views one copy of the canonical item. A user who can view a mapped item but does not have source-team edit access sees read-only controls. Personal Action Items remain private. Private-meeting Action Items, Issues, and Headlines stay private unless the user selects display teams. The endpoint enforces that explicit mapping and removes meeting details from target-team views. Publish the Traction Maestro endpoint before this SPA so the API advertises the mapping capabilities and accepts the assignment data.

Manual release checklist (not run against live records during this implementation): create an item in one team and assign a second accessible team; confirm both teams show one item; change its state and confirm both views update; confirm an inaccessible team assignment is rejected; confirm a mapped viewer without source edit access cannot change it; confirm private meeting items remain private unless explicitly shared and that the receiving team sees a read-only view without meeting details. For Rocks, confirm milestones remain under one Rock. For Scorecard, confirm both teams use one score series.

## Item recurrence

Create/edit dialogs for action items, issues, and headlines include a cadence builder (weekly, every 2 weeks, monthly, or custom weekdays). The schedule is stored as optional `recurrence` on each item's `dataJSON`. Completing a recurring action item archives that instance and creates the next open todo for the following due date. Pure helpers live in `platform/itemRecurrence.ts` (keep identical to `scripts/itemRecurrence.ts`). See `docs/item-recurrence.md`. Publish Traction `completeTodo` when ready; the SPA falls back to existing save/status actions until then.

## Unified meetings and action items

Meetings is the single meeting entry in the sidebar. The old /l10 route redirects there. A Level 10 is the default 90-minute agenda inside Meetings. Team scorecard and review lists remain expanded and refresh every ten seconds. Scheduled private meetings remain under Meetings; their sessions require occurrence access.

Head / Heart / Hands has a 1–5 rating for each area: 1–2 red, 3 amber, 4–5 green. Each attendee can add a note. Ratings are saved by date. Use the check-in date field to review or backfill earlier ratings, including for one-time meetings. Attendees can see each other's check-ins, but can change only their own.

Private meeting check-ins refresh every three seconds while the section is open. The private Headlines section includes permanent headlines, new headlines, and People reviews. Attendees can add a direct report name, a red/yellow/green status, and a note. Everyone invited to that date can read the entries; each attendee can edit or remove their own entries.

One-on-one meetings use the organization template for new sessions on every team. Running meetings keep their saved agenda. The Scorecard section follows Headlines and shows only measurables assigned to that specific meeting. The measurable editor groups team scorecard and one-on-one meeting choices under **Display in**. A team’s meeting list stays collapsed until opened. Records with the same title and date appear as one choice, which assigns every record in that group. Selecting a meeting also selects its team as a display team. One measurable can appear in several meetings and keeps one score history.

Live sessions use the `liveMeetings: 1` bootstrap capability. A team member can start a session. Each joined participant can use Back and Next to move the shared agenda. The facilitator controls Pause and Resume. Joined participants can End the meeting. Other permitted members see the session in their own instance and can Join. The client refreshes session state every three seconds and displays elapsed time using the server time offset. Section totals persist across revisits and exclude pauses. Only joined participants can rate the meeting from 1 to 10 during Conclude or after End. The selected rating appears at once while the save request runs; a failed save restores the previous value. A title-free image pops in at the Conclusion section, waves, then winks. Reduced-motion settings disable the animation. Each participant saves their own rating.

Live session state refreshes every 3 seconds. Meeting notes refresh every 2 seconds, meeting workspace data every 5 seconds, and the Live Meetings menu every 10 seconds. Embedded Headlines, Issues, Action Items, Rocks, and L10 work lists refresh every 10 seconds. These reads pause when the browser tab is hidden. When the tab becomes visible, each poller makes one refresh. A poller does not start another read while its previous read is still running. Live timers still update once each second. Attendee connection indicators update every 5 seconds.

Use the Light/Dark button in the top bar to change the color theme. TenK follows the device theme until you choose a mode. Your choice is saved in this browser.

The server stores each session and each participant separately in existing EOS Meetings rows. Participant joins/ratings do not rewrite the shared timer record. Repeated participant rows are collapsed by user identity and update time. Internal rows are excluded from scheduled meeting APIs. The pure helper `platform/liveSessionModel.ts` must match `scripts/liveSessionModel.ts`. The older meeting-workflow patch remains an unused review artifact; it was not applied for these controls.

Milestone date edits now save automatically after a short typing delay or when the field loses focus. Save and Cancel buttons are removed from this shared editor. Failed edits remain visible with an error. The Action Items page uses reversible Date and Name sorting buttons, and its titles use regular weight. My 90 is labeled My Dashboard.

Vision & Plan shows Mission, Core Values, and BHAG before the 3-Year Plan. Plan editors store Revenue, Profit, Margin, and custom targets with an explicit one-year or three-year horizon. Existing Revenue, Profit, and Margin lines in the three-year vision move into three-year targets when the plan is saved. Older targets without a horizon remain one-year targets.

Scorecard red badges show the full consecutive off-goal count from saved history, including periods outside the displayed range. Empty and unscored periods are skipped. A green period ends the run. The badge starts at three scored periods.

Scorecard rows show consecutive green periods from saved history when the current period is on goal. Green and red streak counts use the full history, apply each period’s goal, and skip empty or unscored periods. Green streaks appear from one period. Red escalation starts at three periods.

Issue lists default to Importance, with highest importance first. New and permanent issues keep independent filters and sort controls. Select Importance again to reverse the order.
