# Multi-person action item assignees

Action items can be assigned to more than one person. The create and edit forms use a checkbox list. For a team action item, the list includes only people with access to that action item's team. In TenK, access to a team is membership on that team. People on other teams the signed-in user can access are not listed. A private meeting action item is scoped to that meeting's attendees, not the wider team roster, and not members of a team the item is merely displayed to. Any team member who can edit the action item can assign any other listed person. The endpoint does not require an admin, owner, or creator role.

## Storage

Each `eosTodos` row still has `ownerId` and `ownerName`. Those remain the first assignee so older clients and native filters keep working.

A saved item also stores:

- `assigneeIds`: every assigned person
- `assigneeNames`: display names in the same order

Rows with no `assigneeIds` are read as a one-person list from `ownerId`. No bulk migration is required.

## Saves and permissions

`saveTodo` and `createLinkedTodo` accept `assigneeIds`. A legacy save that sends only `ownerId` still stores a single assignee.

A newly added person must have access to the action item's team. For a team action item, that means they are on that team's roster. For a private meeting action item, that means they are an attendee of that meeting date. A person already assigned may stay selected after they leave that roster or attendee list. The endpoint does not require the caller to be an admin, the current owner, or the creator. Personal action items stay assigned to the signed-in owner. Displaying an action item on another team does not add that team's members to the assignee list.

The live endpoint still accepts anyone on a team the caller can access until the Traction Maestro save check is published. The SPA limit does not by itself stop a crafted save.

## Filters and notifications

Mine, My Dashboard, private-meeting Mine, person work lists, and archive owner filters include every assignee.

On-time rates count a shared action item for each assigned current member.

Assignment email and text go to each newly added person other than the actor.

Due-date reminders are sent by the separate **TenK Due Date Reminders** formula. That job reads `assigneeIds` and, when the list is empty, the legacy `ownerId`. Each assignee is reminded with that person's own saved rules. The email tag includes the assignee id, so a tag already written for the first owner still matches that person.

## Publish order

Publish the Traction Maestro endpoint, including `todoAssignees: 1`, before relying on live multi-assignee saves. Until that publish, the live endpoint stores only `ownerId`, so extra assignees are not kept. The SPA can still show the checkbox picker and will keep sending the first person as `ownerId`.
