import {firstLast} from '../lib/ui'

export default function AssigneePicker({
  people, selected, selectedNames, onChange, disabled, hint,
}: {
  people: {id: string; name: string; displayName?: string}[]
  selected: string[]
  selectedNames?: string[]
  onChange: (ids: string[]) => void
  disabled?: boolean
  hint?: string
}) {
  const selectedIds = [...new Set(selected.filter(Boolean))]
  const known = new Map(people.map(person => [person.id, person]))

  const toggle = (id: string, checked: boolean) => {
    onChange(checked ? [...selectedIds, id] : selectedIds.filter(value => value !== id))
  }

  return (
    <fieldset className="field team-assignments assignee-picker" aria-label="Assignees" disabled={disabled}>
      <legend>Assignees</legend>
      <p className="field__hint">{hint || 'Select everyone who owns this action item. Only people with access to this team can be assigned. Any team member can assign any team member.'}</p>
      {people.map(person => (
        <label key={person.id}>
          <input
            type="checkbox"
            checked={selectedIds.includes(person.id)}
            disabled={disabled}
            onChange={event => toggle(person.id, event.target.checked)}
          />
          {firstLast(person)}
        </label>
      ))}
      {selectedIds.filter(id => !known.has(id)).map((id, index) => (
        <label key={id}>
          <input type="checkbox" checked disabled />
          {firstLast({name: selectedNames?.[selectedIds.indexOf(id)] || selectedNames?.[index]}) || 'Assigned person'}
        </label>
      ))}
      {people.length === 0 && selectedIds.length === 0 && <p className="field__hint">No team members are available to assign.</p>}
    </fieldset>
  )
}
