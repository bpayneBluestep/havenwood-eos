import {Link} from 'react-router-dom'
import TeamSelector from '../lib/TeamSelector'
import {setMeetingActivityScope} from '../lib/meetingActivityScope'
import MeetingNotes from './MeetingNotes'
import {IssueTimerContext} from './IssueDiscussionTimer'
import LiveSectionContext, {isHeadlinesSection} from './LiveSectionContext'
import MeetingAttendees from './MeetingAttendees'
import {createPortal} from 'react-dom'
import TangentFireworks from './TangentFireworks'
import {Modal,PersonName} from '../lib/ui'
import {lazy,Suspense,useCallback,useEffect,useMemo,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import {getLiveSessions,liveSessionAction,getMeetingTypes,sendMeetingPresence} from '../api'
import type {L10 as L10Data, PersonRef} from '../api'
import {useApp} from '../state'
import {clockText} from './model'
import {isLiveIssuesSection,liveRatingsOpen,liveSectionMs,liveTotalMs,meetingRatingFormat} from '../../../platform/liveSessionModel'
import type {LiveSessionView} from '../../../platform/liveSessionModel'
import {defaultMeetingTypes} from '../../../platform/meetingTypes'
import type {MeetingType} from '../../../platform/meetingTypes'
import {useVisiblePolling} from '../lib/useVisiblePolling'
import {reconcileSessions} from './sessionSnapshot'
import MeetingRating, {CompositeMeetingScore} from './MeetingRating'
import michaelWave from './michael-wave.jpg'
import michaelWink from './michael-wink.jpg'
import './live.css'

// Keep the agenda out of the lobby. Start downloading it during a team join.
const loadAgenda = () => import('../routes/L10')
const L10 = lazy(loadAgenda)
const Issues = lazy(() => import('../routes/Issues'))
const QuickCreateButtons = lazy(() => import('../components/QuickCreateButtons'))

function MeetingControlIcon({kind}:{kind:'pause'|'play'|'back'|'next'}) {
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">{kind==='pause'?<><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></>:kind==='play'?<path d="M7 4v16l13-8z"/>:kind==='back'?<><rect x="4" y="4" width="3" height="16" rx="1"/><path d="M20 4v16L8 12z"/></>:<><path d="M4 4v16l12-8z"/><rect x="17" y="4" width="3" height="16" rx="1"/></>}</svg>
}
export default function LiveMeetings({companyId,meetingId,date,onActiveChange,onPrivateMeetingTypeSelected,onMeetingPreview,renderPrivateSection,fixedMeetingTypeId,requestedSessionId,privateItemContext,peopleReview,agendaPreview}:{requestedSessionId?:string;fixedMeetingTypeId?:string;companyId:string;meetingId?:string;date?:string;onActiveChange?:(active:boolean)=>void;onPrivateMeetingTypeSelected?:(typeId:string)=>void;onMeetingPreview?:(typeId:string)=>void;renderPrivateSection?:(section:{kind:string;label:string;number:number})=>ReactNode;privateItemContext?:{attendees:PersonRef[];onSaved:()=>void};peopleReview?:ReactNode;agendaPreview?:ReactNode}) {
 const {me,liveMeetings,teams,team,company,multiCompany}=useApp()
 const [sessions,setSessions]=useState<LiveSessionView[]>([]),[selected,setSelected]=useState<string|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const [meetingData,setMeetingData]=useState<{sessionId:string;data:L10Data}|null>(null)
 const [itemRevision,setItemRevision]=useState(0)
 const [meetingTypes,setMeetingTypes]=useState<MeetingType[]>(defaultMeetingTypes),[chosenMeetingTypeId,setMeetingTypeId]=useState<string>(),[teamBusy,setTeamBusy]=useState(false),[showRecaps,setShowRecaps]=useState(false)
 useEffect(()=>{let active=true;void getMeetingTypes(companyId).then(catalog=>{if(active)setMeetingTypes(catalog.types)}).catch(()=>{});return()=>{active=false}},[companyId])
 const [viewedIndex,setViewedIndex]=useState<number|null>(null)
 const [tangentBusy,setTangentBusy]=useState(false)
 const optimisticTangent=useRef<{sessionId:string;id:string}|null>(null)
 const requestedHandled=useRef('')
 useEffect(()=>{setViewedIndex(null)},[selected,companyId])
 const [endFor,setEndFor]=useState<string|null>(null)
 useEffect(()=>setEndFor(null),[selected,companyId])
 const [tangentAlert,setTangentAlert]=useState<{id:string;name:string}|null>(null)
 const tangentSeen=useRef<{sessionId:string;ids:Set<string>}>({sessionId:'',ids:new Set()})
 const offset=useRef(0),writing=useRef(false),reading=useRef(false),version=useRef(0),mounted=useRef(true)
 const readSessions=useCallback(async()=>{if(!liveMeetings||writing.current||reading.current)return;reading.current=true;const ticket=++version.current;try{const result=await getLiveSessions({companyId,meetingId,date});if(mounted.current&&!writing.current&&ticket===version.current){setSessions(current=>reconcileSessions(current,result.sessions));setTeamBusy(!!result.teamBusy||result.sessions.some(session=>session.status!=='ended'));offset.current=result.serverNow-Date.now()}}catch(error){if(mounted.current)setError((error as Error).message)}finally{reading.current=false}},[companyId,meetingId,date,liveMeetings])
 useEffect(()=>{if(!liveMeetings)return;mounted.current=true;setSessions([]);setSelected(null);setError('');++version.current;void readSessions();return()=>{mounted.current=false;++version.current}},[companyId,meetingId,date,liveMeetings,readSessions])
 useVisiblePolling(readSessions,3000,liveMeetings)
 async function act(command:string,session?:LiveSessionView,extra:Record<string,unknown>={}){
  if(writing.current)return false
  if (!meetingId && (command === 'start' || command === 'join')) {
    void loadAgenda().catch(() => {}) // The route boundary handles failures on render.
  }
  let targetIndex:number|undefined
  if(command==='next'&&session)targetIndex=session.activeIndex+1
  else if(command==='select'&&typeof extra.index==='number')targetIndex=extra.index
  const changesSection=!!session&&typeof targetIndex==='number'&&Number.isInteger(targetIndex)&&targetIndex>=0&&targetIndex<session.sections.length&&targetIndex!==session.activeIndex
  let optimisticSession:LiveSessionView|undefined
  if(changesSection&&session){
   const now=Date.now()+offset.current
   const sections=session.sections.map((section,index)=>index===session.activeIndex&&session.status==='running'?{...section,spentMs:liveSectionMs(session,index,now)}:section)
   optimisticSession={...session,sections,activeIndex:targetIndex as number,activeStartedAt:session.status==='running'?now:null}
   setSessions(rows=>rows.map(row=>row.id===session.id?optimisticSession!:row))
  }
  if(command==='rate'&&session&&typeof extra.rating==='number'){
   const now=Date.now()+offset.current
   const hasParticipant=session.participants.some(person=>person.userId===me.id)
   const participants=hasParticipant
    ?session.participants.map(person=>person.userId===me.id?{...person,rating:extra.rating as number,updatedAt:now}:person)
    :[...session.participants,{userId:me.id,name:me.name,joinedAt:now,rating:extra.rating as number,updatedAt:now}]
   optimisticSession={...session,participants}
   setSessions(rows=>rows.map(row=>row.id===session.id?optimisticSession!:row))
  }
  writing.current=true;const ticket=++version.current;setBusy(true);setError('')
  try{const result=await liveSessionAction({companyId,meetingId,date,command,sessionId:session?.id,rev:session?.rev,...extra});if(!mounted.current||ticket!==version.current)return false;offset.current=result.serverNow-Date.now();setSessions(rows=>[result,...rows.filter(row=>row.id!==result.id)]);setSelected(result.id);if(changesSection)setViewedIndex(null);return true}catch(error){if(mounted.current){if(optimisticSession&&session)setSessions(rows=>rows.map(row=>row.id===session.id?session:row));setError((error as Error).message)}return false}finally{writing.current=false;if(mounted.current)setBusy(false)}
 }
 async function callTangent(session:LiveSessionView){
  if(tangentBusy)return
  const id='local-'+Date.now();optimisticTangent.current={sessionId:session.id,id};
  setTangentAlert({id,name:me.name});setTangentBusy(true);setError('')
  try{
   const result=await liveSessionAction({companyId,meetingId,date,command:'tangent',sessionId:session.id,rev:session.rev});
   if(!mounted.current)return;
   const own=(result.tangents||[]).filter(event=>event.userId===me.id).slice(-1)[0];
   if(own)tangentSeen.current.ids.add(own.id)
  }catch(error){if(mounted.current)setError('Tangent was shown on your screen, but could not be sent to the meeting. '+(error as Error).message)}
  finally{optimisticTangent.current=null;if(mounted.current)setTangentBusy(false)}
 }
 useEffect(()=>{
  if(!requestedSessionId||requestedHandled.current===companyId+requestedSessionId)return
  const target=sessions.find(row=>row.id===requestedSessionId);if(!target)return
  requestedHandled.current=companyId+requestedSessionId
  if(target.joined||target.status==='ended')setSelected(target.id);else void act('join',target)
 },[requestedSessionId,sessions,companyId])
 const session=sessions.find(row=>row.id===selected)
 const onMeetingDataLoaded=useCallback((data:L10Data)=>{if(!session)return;setMeetingData(current=>current?.sessionId===session.id&&current.data===data?current:{sessionId:session.id,data})},[session?.id])
 const teamMeetingData=meetingData&&meetingData.sessionId===session?.id?meetingData.data:null
 useEffect(()=>setMeetingActivityScope(session?.joined&&session.status!=='ended'?{companyId,sessionId:session.id}:null),[companyId,session?.id,session?.joined,session?.status])
 const [presenceUnavailable,setPresenceUnavailable]=useState(false)
 useEffect(()=>{
  if(!liveMeetings||!session?.joined||session.status==='ended')return
  let active=true,pending=false;setPresenceUnavailable(false)
  const check=async()=>{if(pending)return;pending=true;try{await sendMeetingPresence({companyId,meetingId,date,sessionId:session.id});if(active)setPresenceUnavailable(false)}catch{if(active)setPresenceUnavailable(true)}finally{pending=false}}
  void check();const timer=window.setInterval(()=>void check(),20000)
  return()=>{active=false;window.clearInterval(timer)}
 },[liveMeetings,session?.id,session?.joined,session?.status,companyId,meetingId,date])
 useEffect(()=>{onActiveChange?.(!!session);return()=>onActiveChange?.(false)},[!!session,onActiveChange])
 useEffect(()=>{
  if(!session||!session.joined){tangentSeen.current={sessionId:'',ids:new Set()};setTangentAlert(null);return}
  const events=session.tangents || []
  if(tangentSeen.current.sessionId!==session.id){tangentSeen.current={sessionId:session.id,ids:new Set(events.map(event=>event.id))};setTangentAlert(null);return}
  const unseen=events.filter(event=>!tangentSeen.current.ids.has(event.id)&&!(optimisticTangent.current?.sessionId===session.id&&event.userId===me.id))
  for(const event of events)tangentSeen.current.ids.add(event.id)
  if(unseen.length){const latest=unseen[unseen.length-1];setTangentAlert({id:latest.id,name:latest.name})}
 },[session])
 useEffect(()=>{if(!tangentAlert)return;const timer=window.setTimeout(()=>setTangentAlert(null),10000);return()=>window.clearTimeout(timer)},[tangentAlert])
 if(!liveMeetings)return agendaPreview ?? null
 // Older sessions keep their original stored indexes; new sessions use their snapshot order.
 const legacyOrder=['segue','headlines','todos','scorecard','ids','conclude']
 const legacyLabels=['Segue','Headlines','Action Items','Scorecard','Issues','Conclusion']
 const agenda=session?.meetingTypeId ? session.sections.map((section,index)=>({id:section.id,label:section.label,index})) : legacyOrder.map((id,i)=>({id,label:legacyLabels[i],index:session?.sections.findIndex(section=>section.id===id) ?? -1})).filter(section=>section.index>=0)
 const reviewIndex=session&&!session.canControl&&viewedIndex!==null?viewedIndex:session?.activeIndex||0
 const active=session?.sections[reviewIndex]
 const currentKind=session?.status==='ended'?'conclude':isLiveIssuesSection(active)?'ids':active?.kind || (legacyOrder.includes(active?.id || '')?active!.id:'segue')
 const ratingFormat=session && meetingRatingFormat(session)
 const ownParticipant=session?.participants.find(person=>person.userId===me.id)
 const ownRating=ownParticipant?.rating ?? null
 const ratingSummary=ratingFormat==='one-on-one'?session?.oneOnOneRatingSummary:session?.tacticalRatingSummary
 const currentLabel=session?.status==='ended'?'Conclusion':agenda.find(section=>section.index===reviewIndex)?.label || active?.label || 'Segue'
 const agendaIndex=agenda.findIndex(section=>section.index===session?.activeIndex)
 const previous=agenda[agendaIndex-1]
 const next=agenda[agendaIndex+1]
 const roster=teams?.[companyId] ?? (company?.id===companyId?team:[]) ?? []
 const types=meetingTypes.filter(type=>!type.templateOnly&&(fixedMeetingTypeId?type.id===fixedMeetingTypeId:meetingId?type.scope==='private':true))
 const defaultMeetingTypeId=fixedMeetingTypeId || (meetingId || roster.length===2 ? 'one-on-one' : 'l10')
 const meetingTypeId=chosenMeetingTypeId ?? defaultMeetingTypeId
 const selectedMeetingType=types.find(type=>type.id===meetingTypeId)
 const listed=sessions.filter(session=>showRecaps||session.status!=='ended')
 const sidebar=document.getElementById('live-meeting-sidebar')
 const agendaView=session && <LiveMeetingAgenda session={session} agenda={agenda} reviewIndex={reviewIndex} busy={busy} serverOffset={offset.current} onSelect={index=>session.canControl?void act('select',session,{index}):setViewedIndex(index)}/>
 const sectionContext=useMemo(()=>({section:currentKind,preloadInactive:!meetingId||!!session?.teamContent}),[currentKind,meetingId,session?.teamContent])
 const issueTimer = session?.issueTimerEnabled && currentKind === 'ids' ? {
  session, sectionIndex: reviewIndex, serverOffset: offset.current, busy,
  restart: () => { void act('resetIssueTimer', session) },
  onSolved: () => { void readSessions() },
 } : null
 const privateSectionContent=meetingId&&!session?.teamContent?renderPrivateSection?.({kind:currentKind,label:currentLabel,number:reviewIndex+1}):null
 const privateScope=meetingId&&date&&!session?.teamContent?{meetingId,occurrenceDate:date}:undefined
 const currentMeetingType=session?.meetingTypeId || fixedMeetingTypeId || 'one-on-one'
 const showPeopleReview=privateScope && currentMeetingType!=='l10' && isHeadlinesSection(currentKind,currentLabel)

 return <><section className={"live-meetings"+(session?" live-meetings--active":"")} aria-label="Live meetings"><div className="live-meeting-layout"><div className={"card card__body"+(!session?" meeting-lobby":"")}>{!session&&<><div className="meeting-lobby__heading"><div className="meeting-lobby__intro"><span className="meeting-lobby__symbol" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M16 10l5-3v10l-5-3"/><rect x="3" y="6" width="13" height="12" rx="3"/></svg></span><div><h2>Live meetings</h2></div></div></div><div className="meeting-lobby__setup">{!meetingId&&multiCompany&&<label>Team<TeamSelector /></label>}<label>Meeting type<select aria-label="Meeting type" className="select" value={meetingTypeId} disabled={busy||teamBusy} onChange={event=>setMeetingTypeId(event.target.value)}>{types.map(type=><option key={type.id} value={type.id}>{type.name}{!meetingId&&type.scope==='private'?' · Private':''}</option>)}</select></label><div className="meeting-lobby__actions"><div className="meeting-lobby__primary-action">{selectedMeetingType?.scope==='private'&&!meetingId?<><button className="btn btn--primary" disabled={busy||teamBusy||!me.id||!onPrivateMeetingTypeSelected} onClick={()=>onPrivateMeetingTypeSelected?.(selectedMeetingType.id)}>Start private meeting</button><span className="field__hint">Choose attendees, then start now. Only invited people can see it.</span></>:<button className="btn btn--primary" disabled={busy||!me.id||teamBusy||!types.some(type=>type.id===meetingTypeId)} onClick={()=>void act('start',undefined,{meetingTypeId})}>Start a meeting</button>}</div>{meetingId
  ? <button className="btn btn--primary meeting-lobby__past" aria-pressed={showRecaps}
      onClick={()=>setShowRecaps(value=>!value)}>{showRecaps?'Hide past meetings':'Past meetings'}</button>
  : selectedMeetingType && onMeetingPreview && <button type="button" className="btn btn--primary meeting-lobby__preview"
      onClick={()=>onMeetingPreview(selectedMeetingType.id)}>Meeting preview</button>}</div></div></>}{error&&<p role="alert" className="overdue">{error}</p>}
 {!session?<div className="rows">{teamBusy&&!sessions.some(row=>row.status!=='ended')&&<p className="muted">This team already has a live meeting in progress. Open it from Meetings, or wait for it to end.</p>}{listed.length===0?(showRecaps?<p className="meeting-lobby__empty">No past meetings for this team.</p>:null):listed.map(row=><div className="rowitem" key={row.id}><div className="rowitem__main"><div className="rowitem__title">{row.title} <span className="pill pill--muted">{row.status==='ended'?'Ended':row.status==='paused'?'Paused':'Live'}</span></div><div className="rowitem__meta"><PersonName name={row.hostName} id={row.hostId}/> · {new Date(row.startedAt).toLocaleString()} · {row.participants.length} joined</div></div><button className="btn" disabled={busy} onClick={()=>row.joined||row.status==='ended'?setSelected(row.id):void act('join',row)}>{row.status==='ended'?'View recap':row.joined?'Open meeting':'Join meeting'}</button></div>)}</div>:<>
 <LiveMeetingTimer session={session} currentLabel={currentKind==='ids'?undefined:currentLabel} reviewIndex={reviewIndex} serverOffset={offset.current} viewedIndex={viewedIndex} onFollowHost={()=>setViewedIndex(null)}/>
 {session.status==='ended'&&agendaPreview&&<button type="button" className="btn btn--sm" onClick={()=>setSelected(null)}>Back to meeting agenda</button>}
 {session.status==='ended'&&<section className="meeting-archive-summary" aria-label="Items archived at meeting end">
  <h3>Archived items</h3>
  {session.completionArchive?<>
   <p className="muted" role="status">Archived at close: {session.completionArchive.headline} headlines · {session.completionArchive.todo} Action Items · {session.completionArchive.issue} issues. {session.completionArchive.skipped} items kept because they changed, repeat, or could not be safely archived.</p>
   {session.completionArchive.items?.length?<><p className="muted">This list records what was archived when the meeting ended. Later restores do not change this history.</p><ul>{session.completionArchive.items.map(item=><li key={item.kind+item.id}><span className="muted">{item.kind==='todo'?'Action Item':item.kind==='headline'?'Headline':'Issue'} · </span>{item.title}{item.ownerName&&<span className="muted"> · {item.ownerName}</span>}{item.dueDate&&<span className="muted"> · due {item.dueDate}</span>}</li>)}</ul></>:<p className="muted">{Array.isArray(session.completionArchive.items)?'No checked ordinary items were eligible for archival.':'This older recap does not include an archived-item list.'}</p>}
   {!session.completionArchive.archiveSource&&<p className="muted">Archive source details were not recorded for this meeting. Older items may not appear in the meeting filter.</p>}
  </>:<p className="muted">Archive history was not captured for this older meeting. No past items have been changed.</p>}
  <Link className="btn btn--sm" to={`/archive?team=${encodeURIComponent(companyId)}&meetingId=${encodeURIComponent(session.id)}`}>View this meeting in team archive</Link>
 </section>}

  <div className="live-meeting__controls">
   {session.joined&&session.status!=='ended'&&<button className="btn live-meeting__tangent" disabled={tangentBusy} onClick={()=>void callTangent(session)}>Tangent</button>}
   {!session.joined&&session.status!=='ended'&&<button className="btn btn--primary" disabled={busy} onClick={()=>void act('join',session)}>Join meeting</button>}
   {session.canControl&&session.status!=='ended'&&<button className="btn live-meeting__icon" aria-label={session.status==='paused'?'Resume':'Pause'} title={session.status==='paused'?'Resume':'Pause'} disabled={busy} onClick={()=>void act(session.status==='paused'?'resume':'pause',session)}><MeetingControlIcon kind={session.status==='paused'?'play':'pause'}/></button>}
   {session.joined&&session.status!=='ended'&&<>
    <button className="btn live-meeting__icon" aria-label="Back" title="Previous section" disabled={busy||!previous} onClick={()=>previous&&void act('select',session,{index:previous.index})}><MeetingControlIcon kind="back"/></button>
    <button className="btn live-meeting__icon" aria-label="Next" title="Next section" disabled={busy||!next} onClick={()=>next&&void act('select',session,{index:next.index})}><MeetingControlIcon kind="next"/></button>
   </>}
   {(session.canEnd||session.canControl)&&session.status!=='ended'&&<button className="btn live-meeting__end" aria-label="End meeting" title="End meeting" disabled={busy} onClick={()=>setEndFor(session.id)}>End</button>}
   {session.joined&&session.status!=='ended'&&(!meetingId||session.teamContent||(privateScope&&privateItemContext))&&<Suspense fallback={null}>
    <QuickCreateButtons key={session.id} companyId={companyId} meetingMenu meetingScope={privateScope}
      meetingTeam={privateScope?privateItemContext?.attendees:undefined}
      onSaved={privateScope?privateItemContext?.onSaved:()=>setItemRevision(value=>value+1)}/>
   </Suspense>}
  </div>
 {tangentAlert&&<TangentFireworks key={'fireworks-'+tangentAlert.id}/>}
 {tangentAlert&&<div key={'alert-'+tangentAlert.id} className="live-meeting__alert" role="alert" aria-live="assertive"><strong>Tangent called.</strong><PersonName name={tangentAlert.name}/><button className="btn btn--sm" aria-label="Dismiss tangent alert" onClick={()=>setTangentAlert(null)}>Dismiss</button></div>}
 {sidebar?createPortal(<><LiveMeetingAttendees session={session} roster={roster} serverOffset={offset.current} unavailable={presenceUnavailable}/>{agendaView}</>,sidebar):<><LiveMeetingAttendees session={session} roster={roster} serverOffset={offset.current} unavailable={presenceUnavailable}/>{agendaView}</>}
 <LiveSectionContext.Provider value={sectionContext}><IssueTimerContext.Provider value={issueTimer}><div className="live-meeting__content">
 {currentKind==='conclude'&&<figure className="live-meeting__celebration"><img src={michaelWave} alt="Michael Scott waves, then winks"/><img className="live-meeting__wink" src={michaelWink} alt="" aria-hidden="true"/></figure>}
 {session.supersededBy&&<p className="muted">This earlier session was superseded. Its recorded history is retained.</p>}
 {active?.prompt&&currentKind!=='notes'&&<p className="live-meeting__prompt">{active.prompt}</p>}
 {currentKind==='notes'&&!privateSectionContent&&<div className="card card__body"><h2>{currentLabel}</h2><p className="muted">{active?.prompt || 'Use this time for the discussion.'}</p></div>}
 <Suspense fallback={<p role="status">Loading agenda…</p>}>
 {meetingId&&!session.teamContent?(privateSectionContent??<p className="muted">Review this meeting's {currentLabel.toLowerCase()} using the private follow-ups below.</p>):(!meetingId||session.teamContent)?<>
  <div hidden={currentKind==='ids'||currentKind==='vision'||currentKind==='notes'}><L10 key={companyId+session.id} companyId={companyId} embedded seedSections onDataLoaded={onMeetingDataLoaded} refreshRevision={itemRevision} pollActive={currentKind!=='ids'&&currentKind!=='vision'&&currentKind!=='notes'} section={currentKind==='ids'||currentKind==='vision'||currentKind==='notes'?'segue':currentKind} sectionLabel={currentKind==='ids'||currentKind==='vision'||currentKind==='notes'?'Segue':currentLabel} sectionNumber={reviewIndex+1}/></div>
  <div hidden={currentKind!=='ids'}>{teamMeetingData&&<Issues key={companyId+session.id} companyId={companyId} embedded headingLabel={currentLabel} initialRows={teamMeetingData.issues}/>}</div>
  <div hidden={currentKind!=='vision'}><L10 key={`vision:${companyId}`} companyId={companyId} embedded section="vision" sectionLabel={currentLabel} sectionNumber={reviewIndex+1}/></div>
 </>:currentKind==='rocks'?<L10 companyId={companyId} embedded section="rocks" sectionLabel={currentLabel} sectionNumber={reviewIndex+1}/>:currentKind==='vision'?<L10 companyId={companyId} embedded section="vision" sectionLabel={currentLabel} sectionNumber={reviewIndex+1}/>:null}
 {showPeopleReview && peopleReview}
 </Suspense>
 {meetingId && !session.teamContent && !renderPrivateSection && currentKind!=='rocks' && <p className="muted">Review this meeting's {currentLabel.toLowerCase()} using the private follow-ups below.</p>}
 {(currentKind==='conclude'||session.status==='ended')&&<section><h3>Participants</h3>{session.participants.map(person=><p key={person.userId}><PersonName name={person.name} id={person.userId}/> {person.rating===null?'· Not rated':`· ${person.rating}/${person.ratingMax ?? 10}`}</p>)}</section>}
 </div></IssueTimerContext.Provider></LiveSectionContext.Provider>
 {currentKind==='conclude'&&session.joined&&(ratingFormat
  ? liveRatingsOpen(session)&&<MeetingRating key={session.id} format={ratingFormat}
   savedChoices={ratingFormat==='one-on-one'?session.yourOneOnOneRating:session.yourTacticalRating}
   savedRating={ownRating} savedRatingMax={ownParticipant?.ratingMax ?? 10} busy={busy}
   onSave={choices=>act('rate',session,ratingFormat==='tactical'?{tacticalRatingChoices:choices}:{ratingChoices:choices})}/>
  : <section className="live-meeting__ratings"><h3>Rate this meeting: 1–10</h3><p className="muted">Each joined participant submits their own rating. You can update yours here.</p><div className="seg" role="group" aria-label="Your meeting rating">{Array.from({length:10},(_,i)=>i+1).map(rating=><button key={rating} disabled={busy} aria-pressed={ownRating===rating} onClick={()=>void act('rate',session,{rating})}>{rating}</button>)}</div></section>)}
 {currentKind==='conclude'&&ratingFormat&&ratingSummary&&<CompositeMeetingScore format={ratingFormat} summary={ratingSummary}/>}
 </>}
 {endFor&&session?.id===endFor&&session.status!=='ended'&&<Modal title="End meeting?" onClose={()=>setEndFor(null)}><p>This will end the current meeting. All checked ordinary items visible in this meeting will be archived, including items checked earlier. Permanent and recurring items will stay active. Are you sure you want to continue?</p><div className="live-meeting__controls"><button autoFocus className="btn" onClick={()=>setEndFor(null)}>Cancel</button><button className="btn live-meeting__end" disabled={busy||!(session.canEnd||session.canControl)} onClick={()=>{setEndFor(null);void act('end',session)}}>End meeting</button></div></Modal>}
 </div>{session?.joined&&<MeetingNotes key={companyId+session.id} companyId={companyId} session={session}/>}</div></section>{!session&&agendaPreview}</>
}

function LiveMeetingTimer({session,currentLabel,reviewIndex,serverOffset,viewedIndex,onFollowHost}:{session:LiveSessionView;currentLabel?:string;reviewIndex:number;serverOffset:number;viewedIndex:number|null;onFollowHost:()=>void}) {
 const [clock,setClock]=useState(Date.now())
 useEffect(()=>{
  setClock(Date.now())
  if(session.status!=='running')return
  const timer=window.setInterval(()=>setClock(Date.now()),1000)
  return()=>window.clearInterval(timer)
 },[session.id,session.status])
 const now=clock+serverOffset
 return <div className="live-meeting__timer"><div><span className="muted">{session.status==='ended'?'Meeting ended':session.status==='paused'?'Paused':'Live'} · <PersonName name={session.hostName} id={session.hostId}/></span>{currentLabel&&<h3>{currentLabel}</h3>}{!session.canControl&&viewedIndex!==null&&<div className="meeting-local-view">Browsing independently · Meeting on {session.sections[session.activeIndex]?.label}<button className="btn btn--sm" onClick={onFollowHost}>Follow host</button></div>}</div><div className="live-meeting__clocks"><div><span>Total time</span><strong aria-label="Total time spent">{clockText(liveTotalMs(session,now))}</strong></div><div><span>Section time</span><strong aria-label="Section time spent">{clockText(liveSectionMs(session,reviewIndex,now))}</strong></div></div></div>
}

function LiveMeetingAgenda({session,agenda,reviewIndex,busy,serverOffset,onSelect}:{session:LiveSessionView;agenda:{id:string;label:string;index:number}[];busy:boolean;reviewIndex:number;serverOffset:number;onSelect:(index:number)=>void}) {
 const [clock,setClock]=useState(Date.now())
 useEffect(()=>{
  setClock(Date.now())
  if(session.status!=='running')return
  const timer=window.setInterval(()=>setClock(Date.now()),1000)
  return()=>window.clearInterval(timer)
 },[session.id,session.status])
 const now=clock+serverOffset
 return <aside className="live-meeting__sidebar" aria-label="Meeting agenda"><h3>Agenda and time spent</h3><ol className="live-meeting__agenda">{agenda.map(section=><li key={section.id} className={section.index===reviewIndex?'is-active':''}><button aria-current={section.index===reviewIndex?'step':undefined} disabled={!session.joined||session.status==='ended'||(session.canControl&&busy)} onClick={()=>onSelect(section.index)}>{section.label}<span>{clockText(liveSectionMs(session,section.index,now))} / {session.sections[section.index].minutes} min</span></button></li>)}</ol></aside>
}

function LiveMeetingAttendees({session,roster,serverOffset,unavailable}:{session:LiveSessionView;roster:{id:string;name:string}[];serverOffset:number;unavailable:boolean}) {
 const [clock,setClock]=useState(Date.now)
 useEffect(()=>{const timer=window.setInterval(()=>setClock(Date.now()),5000);return()=>window.clearInterval(timer)},[])
 return <MeetingAttendees session={session} roster={roster} now={clock+serverOffset} unavailable={unavailable}/>
}
