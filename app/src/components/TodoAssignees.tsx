import {Avatar, PersonName} from '../lib/ui'
import {todoAssigneeIds, todoAssigneeNames} from '../../../platform/todoAssignees'
import type {Todo} from '../api'

export default function TodoAssignees({todo, compact = false}: {todo: Pick<Todo, 'ownerId' | 'ownerName' | 'assigneeIds' | 'assigneeNames'>; compact?: boolean}) {
  const ids = todoAssigneeIds(todo)
  const names = todoAssigneeNames(todo)
  if (!ids.length) {
    return <><Avatar name="" sm/><span>Unassigned</span></>
  }
  return (
    <>
      {ids.slice(0, compact ? 2 : 3).map((id, index) => (
        <Avatar key={id} name={names[index] || id} id={id} sm/>
      ))}
      <span>
        {ids.map((id, index) => (
          <span key={id}>
            {index > 0 ? ', ' : ''}
            <PersonName name={names[index] || id} id={id}/>
          </span>
        ))}
      </span>
    </>
  )
}
