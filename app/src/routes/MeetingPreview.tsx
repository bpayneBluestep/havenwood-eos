import {lazy, Suspense, useEffect, useState} from 'react'
import {Link, Navigate, useSearchParams} from 'react-router-dom'
import {getMeetingPreview} from '../api'
import type {MeetingPreviewReply} from '../api'
import {ErrorBanner, Loading} from '../lib/ui'
import {teamOptionName} from '../lib/TeamSelector'
import MeetingAgendaPreview from '../meetings/MeetingAgendaPreview'
import {useApp} from '../state'

const TeamAgenda = lazy(() => import('./L10'))
const Issues = lazy(() => import('./Issues'))

export default function MeetingPreview() {
  const [params]=useSearchParams()
  const {companies}=useApp()
  const team=companies.find(company=>company.id===params.get('team'))
  const typeId=params.get('type')
  if(!team||!typeId)return <div className="page">
    <Link to="/meetings">Meetings</Link>
    <h1>Meeting preview</h1>
    <ErrorBanner error="Select an available team and meeting type in Meetings."/>
  </div>
  return <SelectedMeetingPreview key={JSON.stringify([team.id,typeId])}
    teamId={team.id} teamName={teamOptionName(team)} typeId={typeId}/>
}

function SelectedMeetingPreview({teamId,teamName,typeId}: {teamId:string; teamName:string; typeId:string}) {
  const [preview,setPreview]=useState<MeetingPreviewReply>()
  const [error,setError]=useState('')
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true
    getMeetingPreview(teamId,typeId)
      .then(result=>{if(active)setPreview(result)})
      .catch(err=>{if(active)setError(err.message||'Could not load the agenda.')})
    return ()=>{active=false}
  },[teamId,typeId,retry])
  if(preview?.occurrence){
    const {id,date}=preview.occurrence
    return <Navigate replace to={`/meetings/${encodeURIComponent(id)}?date=${encodeURIComponent(date)}`}/>
  }

  return <div className="page">
    <div className="page__head">
      <div>
        <div className="page__sub"><Link to="/meetings">Meetings</Link></div>
        <h1>Meeting preview</h1>
        <p className="page__sub">{teamName}{preview&&` · ${preview.name}`}</p>
      </div>
    </div>
    {error&&<><ErrorBanner error={error}/><button type="button" className="btn"
      onClick={()=>{setError('');setRetry(count=>count+1)}}>Retry</button></>}
    {!preview&&!error&&<Loading what="Loading meeting preview"/>}
    {preview?.scope==='private'&&<p className="muted">Schedule this meeting to see its {typeId==='one-on-one'?'attendee guides and ':''}private items.</p>}
    {preview&&<MeetingAgendaPreview sections={preview.sections}
      ratingFormat={typeId==='l10'?'tactical':typeId==='one-on-one'?'one-on-one':undefined}
      renderSection={({kind,label,number})=>preview.scope==='private'||kind==='notes'?null:
        <Suspense fallback={<Loading what="Loading section"/>}>
          {kind==='ids'||kind==='issues'
            ? <Issues embedded companyId={teamId} headingLabel={label}/>
            : <TeamAgenda embedded companyId={teamId} section={kind} sectionLabel={label}
                sectionNumber={number} pollActive={false} seedSections/>}
        </Suspense>}/>}
  </div>
}
