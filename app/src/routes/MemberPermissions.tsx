import {useEffect,useState} from 'react'
import {getMemberPermissions,saveMemberPermissions} from '../api'
import type {MemberPermissionsReply} from '../api'
import type {MemberPermissions,PermissionChoice} from '../../../platform/memberPermissions'
import {ErrorBanner,Loading} from '../lib/ui'

function ScopeChecks({label,options,selected,disabled,onChange}:{
  label:string;options:PermissionChoice[];selected:string[];disabled:boolean;onChange:(value:string[])=>void
}){
  const all=[...options,...selected.filter(id=>!options.some(option=>option.id===id)).map(id=>({id,name:'Unavailable scope ('+id+')'}))]
  return <details className="field">
    <summary>{label} ({selected.length})</summary>
    {all.length===0&&<p className="muted">No options available.</p>}
    <div className="member-permission-choices" role="group" aria-label={label}>
      {all.map(option=><label key={option.id}>
        <input type="checkbox" checked={selected.includes(option.id)} disabled={disabled}
          onChange={event=>onChange(event.target.checked?[...selected,option.id]:selected.filter(id=>id!==option.id))}/>
        {option.name}
      </label>)}
    </div>
  </details>
}

export default function MemberPermissionsEditor({personId,teamIds}:{personId:string;teamIds:string[]}){
  const [reply,setReply]=useState<MemberPermissionsReply|null>(null)
  const [draft,setDraft]=useState<MemberPermissions|null>(null)
  const [error,setError]=useState<string|null>(null)
  const [notice,setNotice]=useState('')
  const [saving,setSaving]=useState(false)
  const [reload,setReload]=useState(0)
  useEffect(()=>{
    let active=true
    setReply(null)
    setDraft(null)
    setError(null)
    setNotice('')
    getMemberPermissions(personId).then(result=>{
      if(!active)return
      setReply(result)
      setDraft(result.available?result.permissions:null)
    }).catch(reason=>{if(active)setError(reason.message)})
    return ()=>{active=false}
  },[personId,reload])

  if(!reply)return error?<ErrorBanner error={error}/>:<Loading what="Loading permissions"/>
  if(!reply.available)return <p className="muted">{reply.reason}</p>
  if(!draft)return null

  const {scopes,ownUnitId,directoryAvailable}=reply
  const scorecardTeams=scopes.teams.filter(team=>teamIds.includes(team.id))
  const scorecardTeamIds=new Set(scorecardTeams.map(team=>team.id))
  const scorecardAllowed=scorecardTeams.filter(team=>!draft.blockedScorecardTeamIds.includes(team.id)).map(team=>team.id)
  const dirty=JSON.stringify(draft)!==JSON.stringify(reply.permissions)
  function set<K extends keyof MemberPermissions>(key:K,value:MemberPermissions[K]){
    setDraft(current=>current&&{...current,[key]:value})
    setNotice('')
  }
  const save=async()=>{
    setSaving(true);setError(null);setNotice('')
    try{
      const result=await saveMemberPermissions(personId,draft)
      setReply(result)
      if(result.available){setDraft(result.permissions);setNotice('Permissions saved.')}
    }catch(reason){setError((reason as Error).message)}
    finally{setSaving(false)}
  }
  return <section aria-label="Permissions">
    <ErrorBanner error={error}/>
    <ScopeChecks label="Create teams in these companies" options={scopes.companies} selected={draft.createTeamCompanyIds} disabled={saving} onChange={value=>set('createTeamCompanyIds',value)}/>
    <ScopeChecks label="Add people to teams in these companies" options={scopes.companies} selected={draft.addMemberCompanyIds} disabled={saving} onChange={value=>set('addMemberCompanyIds',value)}/>
    <ScopeChecks label="Add people to these teams" options={scopes.teams} selected={draft.addMemberTeamIds} disabled={saving} onChange={value=>set('addMemberTeamIds',value)}/>
    <div className="field">
      <label><input type="checkbox" checked={draft.viewOwnUnit} disabled={saving||!directoryAvailable} onChange={event=>set('viewOwnUnit',event.target.checked)}/> View people in their own unit</label>
      {!directoryAvailable&&<p className="muted">Directory permissions are pending BlueStep configuration.</p>}
    </div>
    <ScopeChecks label="View people in these other units" options={scopes.units.filter(unit=>unit.id!==ownUnitId)} selected={draft.directoryUnitIds} disabled={saving||!directoryAvailable} onChange={value=>set('directoryUnitIds',value)}/>
    <ScopeChecks label="Create Scorecard items on these teams" options={scorecardTeams} selected={scorecardAllowed} disabled={saving} onChange={value=>set('blockedScorecardTeamIds',[
      ...draft.blockedScorecardTeamIds.filter(id=>!scorecardTeamIds.has(id)),
      ...scorecardTeams.filter(team=>!value.includes(team.id)).map(team=>team.id),
    ])}/>
    <div className="page__actions">
      {error&&<button type="button" className="btn" disabled={saving} onClick={()=>setReload(value=>value+1)}>Reload permissions</button>}
      <button type="button" className="btn btn--primary" disabled={saving||!dirty} onClick={save}>{saving?'Saving…':'Save permissions'}</button>
    </div>
    {notice&&<p role="status">{notice}</p>}
  </section>
}
