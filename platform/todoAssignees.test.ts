import {describe, expect, it} from 'vitest'
import {
  newlyAssignedTodoPeople,
  requestedTodoAssignees,
  storedTodoAssignees,
  todoAssignedTo,
  todoAssigneeIds,
  todoAssigneeLabel,
  validateTodoAssignees,
} from './todoAssignees'

describe('todo assignees', () => {
  it('reads a legacy single owner as a one-person list', () => {
    expect(todoAssigneeIds({ownerId: 'a', ownerName: 'Owner A'})).toEqual(['a'])
    expect(todoAssignedTo({ownerId: 'a'}, 'a')).toBe(true)
    expect(todoAssignedTo({ownerId: 'a'}, 'b')).toBe(false)
  })

  it('prefers a stored assignee list and ignores blanks and duplicates', () => {
    expect(todoAssigneeIds({ownerId: 'a', assigneeIds: ['b', 'a', 'b', '']})).toEqual(['b', 'a'])
    expect(todoAssignedTo({ownerId: 'a', assigneeIds: ['a', 'b']}, 'b')).toBe(true)
  })

  it('names every due-date reminder recipient and falls back to the legacy owner', () => {
    expect(todoAssigneeIds({ownerId: 'a', assigneeIds: ['a', 'b', 'c']})).toEqual(['a', 'b', 'c'])
    expect(todoAssigneeIds({ownerId: 'a'})).toEqual(['a'])
    expect(todoAssigneeIds({ownerId: '', assigneeIds: []})).toEqual([])
  })

  it('keeps an empty assignment unassigned', () => {
    expect(todoAssigneeIds({ownerId: '', assigneeIds: []})).toEqual([])
    expect(todoAssigneeLabel({ownerId: '', ownerName: ''})).toBe('Unassigned')
  })

  it('accepts a legacy ownerId save and a multi-assignee save', () => {
    expect(requestedTodoAssignees({ownerId: 'a', previous: {ownerId: 'b'}})).toEqual(['a'])
    expect(requestedTodoAssignees({assigneeIds: ['a', 'b'], ownerId: 'a'})).toEqual(['a', 'b'])
    expect(requestedTodoAssignees({previous: {ownerId: 'a'}})).toEqual(['a'])
    expect(requestedTodoAssignees({ownerId: ''})).toEqual([])
  })

  it('rejects a non-list assignee payload', () => {
    expect(() => requestedTodoAssignees({assigneeIds: 'a'})).toThrow(/list/)
    expect(() => requestedTodoAssignees({assigneeIds: ['a', 2]})).toThrow(/people/)
  })

  it('lets any allowed teammate be added and keeps an existing assignee', () => {
    const allowed = (id: string) => id === 'a' || id === 'b'
    expect(validateTodoAssignees(['a', 'b'], [], allowed)).toEqual(['a', 'b'])
    expect(validateTodoAssignees(['former'], ['former'], allowed)).toEqual(['former'])
    expect(() => validateTodoAssignees(['outsider'], [], allowed)).toThrow(/team/)
  })

  it('notifies only newly added people other than the actor', () => {
    expect(newlyAssignedTodoPeople(['a'], ['a', 'b', 'c'], 'b')).toEqual(['c'])
  })

  it('stores the first assignee as the legacy owner fields', () => {
    expect(storedTodoAssignees(['b', 'a'], id => id === 'a' ? 'Owner A' : 'Owner B')).toEqual({
      assigneeIds: ['b', 'a'],
      assigneeNames: ['Owner B', 'Owner A'],
      ownerId: 'b',
      ownerName: 'Owner B',
    })
  })
})
