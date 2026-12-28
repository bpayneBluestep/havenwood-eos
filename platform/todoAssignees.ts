/**
 * Multi-person action item assignees.
 * Keep identical to scripts/todoAssignees.ts on the Traction Maestro endpoint.
 *
 * Existing rows store a single ownerId / ownerName. A saved assigneeIds list is
 * the full set. Reads fall back to ownerId so no current assignment is lost.
 */

export interface TodoAssigneeFields {
  ownerId?: unknown
  ownerName?: unknown
  assigneeIds?: unknown
  assigneeNames?: unknown
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function uniquePersonIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const ids: string[] = []
  for (const item of value) {
    const id = text(item)
    if (id && ids.indexOf(id) < 0) ids.push(id)
  }
  return ids
}

/** Stored multi-assignee list, or the legacy single owner. */
export function todoAssigneeIds(todo: TodoAssigneeFields | null | undefined): string[] {
  if (!todo) return []
  const stored = uniquePersonIds(todo.assigneeIds)
  if (stored.length) return stored
  const owner = text(todo.ownerId)
  return owner ? [owner] : []
}

export function todoAssignedTo(todo: TodoAssigneeFields | null | undefined, personId: unknown): boolean {
  const id = text(personId)
  return !!id && todoAssigneeIds(todo).indexOf(id) >= 0
}

export function primaryTodoAssignee(ids: string[]): string {
  return ids[0] || ''
}

export function todoAssigneeNames(todo: TodoAssigneeFields, nameOf?: (id: string) => string): string[] {
  const ids = todoAssigneeIds(todo)
  const storedNames = Array.isArray(todo.assigneeNames) ? todo.assigneeNames : []
  return ids.map((id, index) => {
    const named = nameOf ? text(nameOf(id)) : ''
    if (named) return named
    const stored = text(storedNames[index])
    if (stored) return stored
    if (index === 0 && text(todo.ownerName)) return text(todo.ownerName)
    return id
  })
}

export function todoAssigneeLabel(todo: TodoAssigneeFields, nameOf?: (id: string) => string): string {
  const names = todoAssigneeNames(todo, nameOf)
  return names.length ? names.join(', ') : (text(todo.ownerName) || 'Unassigned')
}

/**
 * Resolve the assignee list a save should store.
 * assigneeIds wins when the client sends it. A legacy ownerId-only save stays
 * a single assignee. When neither field is sent, keep the previous list.
 */
export function requestedTodoAssignees(input: {
  assigneeIds?: unknown
  ownerId?: unknown
  previous?: TodoAssigneeFields | null
}): string[] | null {
  if (input.assigneeIds !== undefined) {
    if (!Array.isArray(input.assigneeIds)) throw new Error('Assignees must be a list of people.')
    if (input.assigneeIds.some(id => typeof id !== 'string' || !text(id))) {
      throw new Error('Choose people from this team.')
    }
    return uniquePersonIds(input.assigneeIds)
  }
  if (input.ownerId !== undefined) {
    const owner = text(input.ownerId)
    return owner ? [owner] : []
  }
  return input.previous ? todoAssigneeIds(input.previous) : null
}

/** New people must be allowed. People already assigned may stay after they leave a roster. */
export function validateTodoAssignees(selected: string[], previous: string[], allowed: (id: string) => boolean): string[] {
  for (const id of selected) {
    if (previous.indexOf(id) >= 0) continue
    if (!allowed(id)) throw new Error('Choose people who have access to this team.')
  }
  return selected
}

export function newlyAssignedTodoPeople(previous: string[], next: string[], actorId: string): string[] {
  const actor = text(actorId)
  return next.filter(id => id && id !== actor && previous.indexOf(id) < 0)
}

export function storedTodoAssignees(ids: string[], nameOf: (id: string) => string): {
  assigneeIds: string[]
  assigneeNames: string[]
  ownerId: string
  ownerName: string
} {
  const assigneeIds = uniquePersonIds(ids)
  const assigneeNames = assigneeIds.map(id => text(nameOf(id)))
  return {
    assigneeIds,
    assigneeNames,
    ownerId: primaryTodoAssignee(assigneeIds),
    ownerName: assigneeNames[0] || '',
  }
}
