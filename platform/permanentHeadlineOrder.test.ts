import {describe, expect, it} from 'vitest'
import {
  UNCATEGORIZED_GROUP,
  groupPermanentHeadlines,
  hasPermanentCustomOrder,
  knownPermanentGroups,
  movePermanentId,
  normalizePermanentGroup,
  permanentHeadlineLayoutFromSave,
  permanentLayoutPatch,
  permanentOrderForTeam,
  readPermanentHeadlineLayout,
  shiftPermanentId,
  sortPermanentHeadlines,
  withTeamPermanentGroup,
  withTeamPermanentOrder,
} from './permanentHeadlineOrder'

const row = (id: string, extra: Record<string, unknown> = {}) => ({id, createdAt: '2026-11-01', ...extra})

describe('permanent headline order', () => {
  it('reads a team-specific order and falls back to a legacy number', () => {
    expect(permanentOrderForTeam(row('a', {permanentOrders: {source: 2, other: 9}}), 'source')).toBe(2)
    expect(permanentOrderForTeam(row('a', {permanentOrder: 4}), 'source')).toBe(4)
    expect(permanentOrderForTeam(row('a'), 'source')).toBeNull()
  })

  it('sorts saved order first and leaves unordered headlines newest last', () => {
    const rows = [
      row('new', {createdAt: '2026-12-01'}),
      row('b', {permanentOrders: {source: 2}, createdAt: '2026-10-01'}),
      row('a', {permanentOrders: {source: 1}, createdAt: '2026-09-01'}),
      row('other-team', {permanentOrders: {other: 1}, createdAt: '2026-11-15'}),
    ]
    expect(sortPermanentHeadlines(rows, 'source').map(item => item.id)).toEqual(['a', 'b', 'new', 'other-team'])
    expect(hasPermanentCustomOrder(rows, 'source')).toBe(true)
    expect(hasPermanentCustomOrder(rows, 'missing')).toBe(false)
  })

  it('moves and shifts ids without dropping neighbors', () => {
    expect(movePermanentId(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b'])
    expect(shiftPermanentId(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(shiftPermanentId(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c'])
  })

  it('keeps another team order when writing this team layout', () => {
    const current = row('a', {permanentOrders: {other: 7}, permanentGroups: {other: 'Ops'}})
    expect(permanentLayoutPatch(current, 'source', 3, 'People')).toEqual({
      permanentOrders: {other: 7, source: 3},
      permanentGroups: {other: 'Ops', source: 'People'},
      permanentOrder: 3,
      permanentGroup: 'People',
    })
    expect(withTeamPermanentOrder(current, 'source', 1).permanentOrders).toEqual({other: 7, source: 1})
    expect(withTeamPermanentGroup(current, 'source', '  ').permanentGroups).toEqual({other: 'Ops'})
  })

  it('groups custom-ordered rows and keeps Uncategorized last', () => {
    const rows = sortPermanentHeadlines([
      row('people', {permanentOrders: {source: 1}, permanentGroups: {source: 'People'}}),
      row('loose', {permanentOrders: {source: 2}}),
      row('ops', {permanentOrders: {source: 3}, permanentGroups: {source: 'Ops'}}),
      row('people-2', {permanentOrders: {source: 4}, permanentGroups: {source: 'People'}}),
    ], 'source')
    expect(groupPermanentHeadlines(rows, 'source')).toEqual([
      {name: 'People', rows: [rows[0], rows[3]]},
      {name: 'Ops', rows: [rows[2]]},
      {name: UNCATEGORIZED_GROUP, rows: [rows[1]]},
    ])
    expect(groupPermanentHeadlines([row('a'), row('b')], 'source')).toEqual([{name: '', rows: [row('a'), row('b')]}])
    expect(knownPermanentGroups(rows, 'source')).toEqual(['Ops', 'People'])
    expect(normalizePermanentGroup(' Uncategorized ')).toBe('')
    expect(normalizePermanentGroup('  Team   Risks ')).toBe('Team Risks')
  })

  it('reads back a saved team order and section', () => {
    const stored = {id: 'a', createdAt: '2026-12-01', permanentOrders: {other: 4}, permanentGroups: {other: 'Ops'}}
    const saved = permanentHeadlineLayoutFromSave(stored, {
      permanentOrders: {other: 4, source: 2},
      permanentGroups: {other: 'Ops', source: 'People'},
      permanentOrder: 2,
      permanentGroup: 'People',
    }, 'source')
    expect(saved).toEqual({
      permanentOrders: {other: 4, source: 2},
      permanentGroups: {other: 'Ops', source: 'People'},
      permanentOrder: 2,
      permanentGroup: 'People',
    })
    const read = readPermanentHeadlineLayout({...stored, ...saved, body: 'People Risks'})
    expect(permanentOrderForTeam(read, 'source')).toBe(2)
    expect(read.permanentGroups).toEqual({other: 'Ops', source: 'People'})
    const rows = sortPermanentHeadlines([
      readPermanentHeadlineLayout({id: 'b', createdAt: '2026-12-03', ...permanentHeadlineLayoutFromSave({id: 'b'}, {permanentOrder: 1, permanentGroup: ''}, 'source')}),
      read,
    ], 'source')
    expect(rows.map(item => item.id)).toEqual(['b', 'a'])
    expect(permanentHeadlineLayoutFromSave(stored, {}, 'source')).toBeNull()
  })
})
