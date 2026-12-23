# Permanent headline order

Permanent headlines keep their existing date and author sorts. A team can also save a custom order and optional sections.

## Storage

Each `eosHeadlines` `dataJSON` row may carry:

- `permanentOrders`: `{ [teamId]: number }` — 1-based order for that viewing team
- `permanentGroups`: `{ [teamId]: string }` — section name for that viewing team
- `permanentOrder` / `permanentGroup`: legacy single-team fallbacks

Order is per viewing team so a headline assigned to more than one team can sit in a different place on each team. The pure helpers live in `platform/permanentHeadlineOrder.ts` and must stay identical to `scripts/permanentHeadlineOrder.ts`.

## Endpoint

`saveHeadline` must accept and persist `permanentOrders`, `permanentGroups`, `permanentOrder`, and `permanentGroup`. Normalize maps with the helpers above. Empty group names clear that team's section. A stale `rev` still rejects the write.

`headlineOf` returns the full `dataJSON`, and `getHeadlines` returns those objects. Reads include the new fields once they are stored. `saveHeadline` merges the layout fields with `permanentHeadlineLayoutFromSave` and writes them through `applyPatch`.

The handler lives in Traction Maestro `draft/scripts/headlinesActions.ts`. A copy of that handler and `scripts/permanentHeadlineOrder.ts` is kept in this repo under `scripts/`. GitHub cannot publish the endpoint. Publish the Traction Maestro change before live save works. Until that publish, the live `saveHeadline` still ignores the new keys and the Headlines page reports that the team order was not saved.

## Use

On Headlines, use Up, Down, or drag to set the team order. The sort control switches to **Custom order**. Choose Newest, Oldest, or Author to view another sort without losing the saved order. Set **Section** on a row or in the headline editor to group items. Custom order shows collapsible sections, with **Uncategorized** last.
