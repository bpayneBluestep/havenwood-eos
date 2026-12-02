import type {CompanyBrief} from '../api'
import {groupTeamsByKind, teamOptionName} from '../lib/TeamSelector'
export default function IssueTeamPicker({teams,selected,onChange,disabled,allowEmpty=false,description}: {teams: CompanyBrief[];selected:string[];onChange:(ids:string[])=>void;disabled?:boolean;allowEmpty?:boolean;description?:string}) {
  const {companyTeams,customTeams}=groupTeamsByKind(teams)
  const renderTeams=(options:CompanyBrief[])=>options.map(team=><label key={team.id}><input type="checkbox" checked={selected.includes(team.id)} disabled={disabled} onChange={event => onChange(event.target.checked ? [...selected,team.id] : selected.filter(id => id !== team.id))}/>{teamOptionName(team)}</label>)
  return <fieldset className="field team-assignments" aria-label="Teams that can display this issue" disabled={disabled}>
    <legend>Display in teams</legend>
    <p className="field__hint">{description || 'Selected teams see the same issue. This does not give their members permission to edit it.'}{allowEmpty?' Leave all teams unchecked to keep the issue private to the meeting.':''}</p>
    {companyTeams.length > 0 && customTeams.length > 0 ? <><div className="team-assignments__group"><strong>Company teams</strong>{renderTeams(companyTeams)}</div><div className="team-assignments__group"><strong>Teams</strong>{renderTeams(customTeams)}</div></> : renderTeams([...companyTeams,...customTeams])}
  </fieldset>
}
