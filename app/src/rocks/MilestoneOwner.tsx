import type { Milestone, PersonRef, Rock } from '../api'
import { Avatar, firstLast, PersonName } from '../lib/ui'
import { useApp } from '../state'

type Assignee = Partial<Pick<Milestone, 'ownerId' | 'ownerName'>>

export function MilestoneOwner({ milestone, rock, people = [], showName = false }: {
  milestone: Assignee
  rock?: Assignee
  people?: PersonRef[]
  showName?: boolean
}) {
  const id = milestone.ownerId || rock?.ownerId
  const storedName = milestone.ownerId && milestone.ownerId !== rock?.ownerId
    ? milestone.ownerName
    : rock?.ownerName || milestone.ownerName
  const name = people.find(person => person.id === id)?.name || storedName
  return (
    <span className="owner milestone-owner">
      <Avatar id={id} name={name} sm initialsOnly />
      {showName && <PersonName id={id} name={name} />}
    </span>
  )
}

export function MilestoneOwnerSelect({ rock, people, value, valueName, disabled, onChange }: {
  rock: Pick<Rock, 'ownerId' | 'ownerName'>
  people: PersonRef[]
  value: string
  valueName?: string
  disabled?: boolean
  onChange: (id: string) => void
}) {
  const { teams } = useApp()
  const choices = new Map([...people, ...Object.values(teams || {}).flat()].map(person => [person.id, person]))
  const rockOwner = firstLast({ name: choices.get(rock.ownerId)?.name || rock.ownerName })
  return (
    <select className="select" aria-label="Milestone owner" value={value} disabled={disabled}
      onChange={event => onChange(event.target.value)}>
      <option value="">{rockOwner ? `Rock owner (${rockOwner})` : 'Rock owner'}</option>
      {Array.from(choices.values(), person => <option key={person.id} value={person.id}>{firstLast(person)}</option>)}
      {value && !choices.has(value) && <option value={value}>{firstLast({name: valueName}) || 'Current assignee'}</option>}
    </select>
  )
}
