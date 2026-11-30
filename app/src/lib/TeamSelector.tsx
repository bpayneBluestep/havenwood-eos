import {useApp} from '../state'
import type {CompanyBrief} from '../api'

export function groupTeamsByKind(teams: CompanyBrief[]) {
  return {
    companyTeams: teams.filter(team => (team.kind || 'company') === 'company'),
    customTeams: teams.filter(team => team.kind === 'custom'),
  }
}

export function teamOptionName(team: CompanyBrief): string {
  return team.kind === 'custom' ? team.name : team.settings?.displayName || team.name || team.id
}

export default function TeamSelector() {
  const {company,companies,multiCompany,setCompanyId}=useApp()
  if(!multiCompany)return null
  const {companyTeams,customTeams}=groupTeamsByKind(companies)
  const option=(c:typeof company)=><option key={c.id} value={c.id}>{teamOptionName(c)}{c.settings?.eosActive===false?' (inactive)':''}</option>
  return <select className="select" style={{width:'auto',maxWidth:240}} value={company.id} onChange={e=>setCompanyId(e.target.value)} aria-label="Team">
    {customTeams.length===0?companyTeams.map(option):<>{companyTeams.length>0&&<optgroup label="Company teams">{companyTeams.map(option)}</optgroup>}<optgroup label="Teams">{customTeams.map(option)}</optgroup></>}
  </select>
}
