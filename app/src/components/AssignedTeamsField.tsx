import type {CompanyBrief} from '../api'
import {groupTeamsByKind, teamOptionName} from '../lib/TeamSelector'

export interface AssignedTeamsFieldProps {
  teams: CompanyBrief[]
  /** `undefined` selects the default team; an empty list is an invalid choice. */
  selected?: string[]
  defaultTeamId: string
  onChange: (teamIds: string[]) => void
  disabled?: boolean
  allowEmpty?: boolean
  description?: string
}

/** Select the teams where one canonical item is displayed. */
export default function AssignedTeamsField({teams, selected, defaultTeamId, onChange, disabled, allowEmpty=false, description}: AssignedTeamsFieldProps) {
  const selectedIds = [...new Set(selected === undefined ? (defaultTeamId ? [defaultTeamId] : []) : selected)]
  const {companyTeams, customTeams} = groupTeamsByKind(teams)
  const invalid = selectedIds.length === 0 && !allowEmpty

  const renderTeams = (items: CompanyBrief[]) => items.map(team => (
    <label key={team.id}>
      <input
        type="checkbox"
        checked={selectedIds.includes(team.id)}
        disabled={disabled}
        onChange={event => onChange(event.target.checked
          ? [...selectedIds, team.id]
          : selectedIds.filter(id => id !== team.id))}
      />
      {teamOptionName(team)}
    </label>
  ))

  return <fieldset className="field team-assignments" aria-label="Teams that can display this item" aria-invalid={invalid} disabled={disabled}>
    <legend>Display in teams</legend>
    <p className="field__hint">{description || 'Selected teams see the same item. This does not give their members permission to edit it.'}</p>
    {companyTeams.length > 0 && customTeams.length > 0 ? <>
      <div className="team-assignments__group"><strong>Company teams</strong>{renderTeams(companyTeams)}</div>
      <div className="team-assignments__group"><strong>Teams</strong>{renderTeams(customTeams)}</div>
    </> : renderTeams([...companyTeams, ...customTeams])}
    {selectedIds.filter(id => !teams.some(team => team.id === id)).map(id => <label key={id}>
      <input type="checkbox" checked disabled />
      Existing team (not currently accessible)
    </label>)}
    {invalid && <p className="field__hint" role="alert">Select at least one team.</p>}
  </fieldset>
}
