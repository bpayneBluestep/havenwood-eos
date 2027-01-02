import {TodoModal, TodoRow} from './Todos'
import Issues from './Issues'
import Rocks from './Rocks'
import {HeadlineForm} from './Headlines'
import {DropToIssueModal} from '../components/DropToIssue'
import Scorecard from './Scorecard'
import Vision from './Vision'
import type {Todo,Headline} from '../api'
import LiveMeetings from '../meetings/LiveMeetings'
import MeetingPeople from '../meetings/MeetingPeople'
import MeetingAgendaPreview from '../meetings/MeetingAgendaPreview'
import {MeetingWorkGuides} from '../components/WorkGuide'
import {isHeadlinesSection} from '../meetings/LiveSectionContext'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useLocation } from 'react-router-dom'
import {
  archiveMeeting, getMeeting, getMeetingOccurrence, markHeadlineRead,
  getMeetingCheckIns, saveMeetingCheckIn, setOccurrenceAttendees, toggleTodoCompletion,
} from '../api'
import type { Meeting as MeetingT, MeetingCheckIn, MeetingOccurrence, Occurrence, Person } from '../api'
import { Avatar, PersonName, Empty, ErrorBanner, Loading, Modal, fmtDate, firstLast, todayIso } from '../lib/ui'
import { MeetingForm, freqLabel } from './Meetings'
import {useApp} from '../state'
import {compareDates,compareNames,isOverdue} from '../lib/listModel'
import {todoAssignedTo,todoAssigneeLabel} from '../../../platform/todoAssignees'
import {useToday} from '../lib/useToday'
import {VoiceDictationTextarea} from '../components/VoiceDictation'
import {useVisiblePolling} from '../lib/useVisiblePolling'
import {reconcileRows} from '../lib/reconcileRows'
import {getEarlierOneOnOneCheckIns, oneOnOneAttendeeIds} from '../meetings/checkInHistory'

/*
 * One private meeting. Pick a date; see who is invited to THAT date and the
 * meeting's own to-dos, issues and headlines. Open items carry forward from
 * date to date; closed ones stay on the date they were raised.
 *
 * Everything added here is created inside the meeting (meetingId + date), so
 * it never shows on the company lists or the company L10.
 */
export default function Meeting() {
  const {me,companies} = useApp()
  const {id=''}=useParams()
  const query=new URLSearchParams(useLocation().search)
  const requestedSessionId=query.get('session')||undefined
  const requestedDate=query.get('date')||''
  const [meeting, setMeeting] = useState<MeetingT | null>(null)
  const [occs, setOccs] = useState<Occurrence[]>([])
  const [roster, setRoster] = useState<Person[]>([])
  const [date, setDate] = useState<string>(requestedDate)
  const [loadedOccurrence, setOcc] = useState<MeetingOccurrence | null>(null)
  const occ = loadedOccurrence?.meeting.id===id && loadedOccurrence.date===date ? loadedOccurrence : null
  const occurrenceRequest = useRef(0)
  const [err, setErr] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [editing, setEditing] = useState(false)
  const [thisDate, setThisDate] = useState(false)
  const [loadingEarlier,setLoadingEarlier]=useState(false)
  const [earlierDateCursor,setEarlierDateCursor]=useState('')

  const loadSeries = useCallback(() => {
    setErr(null)
    getMeeting(id)
      .then(async r => {
        let occurrences=r.occurrences
        if(/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)&&requestedDate>todayIso()&&
          !occurrences.some(item=>item.date===requestedDate)){
          const requested=await getMeeting(id,requestedDate,requestedDate)
          occurrences=[...occurrences,...requested.occurrences].sort((a,b)=>a.date.localeCompare(b.date))
        }
        setMeeting(r.meeting); setOccs(occurrences); setRoster(r.roster); setEarlierDateCursor('')
        setDate(cur => {
          if (cur && occurrences.some(o => o.date === cur)) return cur
          const t = todayIso()
          const next = occurrences.find(o => o.date >= t)
          return (next || occurrences[occurrences.length - 1] || { date: '' }).date
        })
      })
      .catch(e => { if (e.code === 'NOT_FOUND') setNotFound(true); else setErr(e.message) })
  }, [id, requestedDate])

  const loadOcc = useCallback(() => {
    const request=++occurrenceRequest.current
    if (!date) { setOcc(null); return }
    getMeetingOccurrence(id, date)
      .then(result=>{if(request===occurrenceRequest.current)setOcc(result)})
      .catch(e=>{if(request===occurrenceRequest.current)setErr(e.message)})
  }, [id, date])

  useEffect(() => { loadSeries() }, [loadSeries])
  useEffect(() => { setOcc(null); loadOcc(); return ()=>{occurrenceRequest.current++} }, [loadOcc])

  const reloadAll = () => { loadSeries(); loadOcc() }
  const earliestDate=earlierDateCursor||occs[0]?.date||''
  const hasEarlierDates=!!meeting?.recurrence.start&&!!earliestDate&&earliestDate>meeting.recurrence.start
  const loadEarlierDates=async()=>{
    if(!meeting||!hasEarlierDates)return
    const to=shiftIsoDate(earliestDate,-1)
    const windowStart=shiftIsoDate(to,-55)
    const from=windowStart<meeting.recurrence.start?meeting.recurrence.start:windowStart
    setLoadingEarlier(true)
    try{
      const result=await getMeeting(id,from,to)
      setEarlierDateCursor(from)
      setOccs(current=>{const byDate=new Map(current.map(item=>[item.date,item]));for(const item of result.occurrences)byDate.set(item.date,item);return [...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date))})
    }catch(error:any){setErr(error.message||'Could not load earlier dates.')}
    finally{setLoadingEarlier(false)}
  }
  const renderPrivateSection = ({kind,label}:{kind:string;label:string}) => {
    if(!occ)return null
    const sectionKind=kind.toLowerCase(),sectionLabel=label.trim().toLowerCase()
    if(sectionKind==='segue'||sectionLabel.includes('head / heart / hands')||sectionLabel.includes('check-in'))return <div key={`${id}:${date}`}>
      {(!occ.meeting.meetingTypeId||occ.meeting.meetingTypeId==='one-on-one')&&occ.workGuides?.length===2&&<MeetingWorkGuides guides={occ.workGuides}/>}
      <HeadHeartHandsCard occ={occ} onError={setErr}/>
    </div>
    if(isHeadlinesSection(kind,label))return <HeadlinesCard key={id+date} occ={occ} onChange={loadOcc} onError={setErr}/>
    if(sectionKind==='todos'||sectionLabel.includes('action item')||sectionLabel==='to-dos')return <TodosCard key={id+date} occ={occ} onChange={loadOcc} onError={setErr}/>
    if(sectionKind==='ids'||sectionKind==='issues'||sectionLabel==='issues')return <Issues key={id+date} embedded companyId={meeting?.companyId} headingLabel={label} initialRows={occ.issues} meetingScope={{meetingId:occ.meeting.id,occurrenceDate:occ.date}} meetingTeam={occ.attendees} onChange={loadOcc}/>
    if(sectionKind==='rocks'||sectionLabel.includes('rock'))return <Rocks key={id+date} embedded companyId={meeting?.companyId} headingLabel={label}/>
    if(sectionKind==='scorecard'||sectionLabel.includes('scorecard')||sectionLabel.includes('grit'))return <Scorecard key={id+date} companyId={meeting?.companyId} embedded meetingId={occ.meeting.id} meetingDate={occ.date}/>
    if(sectionKind==='vision'&&occ.agenda){
      const team=companies?.find(team=>team.id===occ.meeting.companyId)
      return <Vision embedded companyId={team?.homeId||occ.meeting.companyId}/>
    }
    return null
  }

  if (notFound) {
    return (
      <div className="page">
        <div className="card"><Empty title="Meeting not found">It may have been removed, or you are not invited to it.</Empty></div>
        <p><Link to="/meetings">Back to meetings</Link></p>
      </div>
    )
  }
  if (!meeting) return <div className="page"><ErrorBanner error={err} /><Loading what="Loading meeting" /></div>

  const archive = async () => {
    try { await archiveMeeting(meeting.id, !!meeting.archivedAt); reloadAll() } catch (e: any) { setErr(e.message) }
  }
  const peopleReview=occ&&!occ.cancelled&&occ.attendees.some(person=>person.id===me.id)
    ?<MeetingPeople key={`${id}:${date}`} occurrence={occ} occurrences={occs}
        loadEarlierDates={hasEarlierDates?loadEarlierDates:undefined} loadingEarlierDates={loadingEarlier}/>
    :null
  const agendaPreview=occ?.agenda?.length ? <MeetingAgendaPreview key={`${id}:${date}`}
    sections={occ.agenda} ratingFormat={!occ.meeting.meetingTypeId||occ.meeting.meetingTypeId==='one-on-one'?'one-on-one':undefined}
    renderSection={section=><>
      {renderPrivateSection(section)}
      {isHeadlinesSection(section.kind,section.label)&&peopleReview}
    </>}/> : null

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <div className="page__sub"><Link to="/meetings">Meetings</Link></div>
          <h1>{meeting.title}</h1>
          <div className="page__sub">
            {freqLabel(meeting.recurrence)} · {meeting.companyName} · private to the people invited
          </div>
        </div>
        <div className="page__actions">
          <select className="select" style={{ width: 'auto' }} value={date} onChange={e => setDate(e.target.value)} aria-label="Date">
            {occs.length === 0 && <option value="">No dates in range</option>}
            {occs.map(o => (
              <option key={o.date} value={o.date}>{fmtDate(o.date)}{o.cancelled ? ' (cancelled)' : ''}</option>
            ))}
          </select>
          {hasEarlierDates&&<button className="btn" onClick={()=>void loadEarlierDates()} disabled={loadingEarlier}>{loadingEarlier?'Loading…':'Load earlier dates'}</button>}
          {meeting.canEdit && date && <button className="btn" onClick={() => setThisDate(true)}>This date only…</button>}
          {meeting.canEdit && <button className="btn" onClick={() => setEditing(true)}>Edit meeting</button>}
          {meeting.canEdit && <button className="btn" onClick={archive}>{meeting.archivedAt ? 'Restore' : 'Archive'}</button>}
        </div>
      </div>

      <ErrorBanner error={err} onDismiss={() => setErr(null)} />

      {!date ? (
        <div className="card"><Empty title="No dates">This meeting has no dates in the next or last eight weeks.</Empty></div>
      ) : !occ ? (
        <Loading what="Loading this date" />
      ) : (
        <>
          {occ.cancelled && (
            <div className="banner banner--warn" style={{ marginBottom: 12 }}>
              <div><div className="banner__b">Cancelled</div>This date is cancelled. Its items are still here.</div>
            </div>
          )}
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="card__head"><h2>Invited on {fmtDate(occ.date)}</h2></div>
            <div className="card__body" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {occ.attendees.map(a => (
                <span key={a.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Avatar name={a.name} id={a.id} sm /><PersonName name={a.name} id={a.id}/>
                </span>
              ))}
            </div>
          </div>
          <LiveMeetings key={id+date} companyId={meeting.companyId} fixedMeetingTypeId={meeting.meetingTypeId} meetingId={id} date={date} requestedSessionId={requestedSessionId} renderPrivateSection={renderPrivateSection} privateItemContext={{attendees:occ.attendees,onSaved:loadOcc}}
            peopleReview={peopleReview} agendaPreview={agendaPreview}/>
        </>
      )}

      {editing && (
        <Modal title="Edit meeting" onClose={() => setEditing(false)}>
          <MeetingForm meeting={meeting} roster={roster} onDone={() => { setEditing(false); reloadAll() }} onCancel={() => setEditing(false)} />
        </Modal>
      )}
      {thisDate && (
        <Modal title={`Only ${fmtDate(date)}`} onClose={() => setThisDate(false)}>
          <ThisDateForm meeting={meeting} occ={occs.find(o => o.date === date)} roster={roster} date={date}
            onDone={() => { setThisDate(false); reloadAll() }} onCancel={() => setThisDate(false)} />
        </Modal>
      )}
    </div>
  )
}

/*
 * Google-Calendar "this event only": invite someone to one date, drop someone
 * from one date, or cancel one date. The regular list is untouched.
 */
function ThisDateForm({
  meeting, occ, roster, date, onDone, onCancel,
}: { meeting: MeetingT; occ?: Occurrence; roster: Person[]; date: string; onDone: () => void; onCancel: () => void }) {
  const series = useMemo(() => meeting.attendees.map(a => a.id), [meeting])
  const invited = useMemo(() => (occ ? occ.attendees.map(a => a.id) : series), [occ, series])
  const [ids, setIds] = useState<string[]>(invited)
  const [cancelled, setCancelled] = useState(!!occ?.cancelled)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const toggle = (id: string) => setIds(cur => (cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]))

  const submit = async () => {
    setBusy(true); setErr(null)
    try {
      await setOccurrenceAttendees({
        id: meeting.id, date, rev: meeting.rev, cancelled,
        add: ids.filter(x => !series.includes(x)),
        remove: series.filter(x => !ids.includes(x)),
      })
      onDone()
    } catch (e: any) { setErr(e.message) }
    finally { setBusy(false) }
  }

  return (
    <>
      <ErrorBanner error={err} onDismiss={() => setErr(null)} />
      <div className="field__hint" style={{ marginBottom: 8 }}>
        Changes apply to {fmtDate(date)} only. Someone added here sees this date and nothing else.
      </div>
      <div style={{ maxHeight: 240, overflowY: 'auto', marginBottom: 10 }}>
        {roster.map(p => (
          <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
            <input type="checkbox" checked={ids.includes(p.id)} onChange={() => toggle(p.id)} />
            <Avatar name={p.name} id={p.id} sm />
            {firstLast(p)}
            {series.includes(p.id) ? '' : <span className="faint"> (this date only)</span>}
          </label>
        ))}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <input type="checkbox" checked={cancelled} onChange={e => setCancelled(e.target.checked)} />
        Cancel this date
      </label>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="btn btn--primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Save for this date'}</button>
      </div>
    </>
  )
}

interface CardProps { occ: MeetingOccurrence; onChange: () => void; onError: (m: string) => void }

function where(occ: MeetingOccurrence) {
  return { companyId: occ.meeting.companyId, meetingId: occ.meeting.id, occurrenceDate: occ.date }
}

function shiftIsoDate(value:string,days:number):string{
  const [year,month,day]=value.split('-').map(Number)
  return new Date(Date.UTC(year,month-1,day+days)).toISOString().slice(0,10)
}

type CheckInRatings={head:number|null;heart:number|null;hands:number|null}
const emptyRatings:CheckInRatings={head:null,heart:null,hands:null}
const emptyCheckIns:MeetingCheckIn[]=[]
const ratingOptions=[{value:1,label:'1 — Very low'},{value:2,label:'2 — Low'},{value:3,label:'3 — Okay'},{value:4,label:'4 — Good'},{value:5,label:'5 — Great'}]
function ratingTone(value:number|null):string{return value===null?'empty':value<=2?'low':value===3?'middle':'high'}

function HeadHeartHandsCard({occ,onError}:{occ:MeetingOccurrence;onError:(message:string)=>void}){
  const {me}=useApp()
  const [rows,setRows]=useState(occ.checkIns||emptyCheckIns)
  const [entryDate,setEntryDate]=useState(occ.date)
  const saved=rows.find(row=>row.ownerId===me.id&&row.occurrenceDate===entryDate)
  const [ratings,setRatings]=useState<CheckInRatings>(emptyRatings)
  const [note,setNote]=useState('')
  const [draftDirty,setDraftDirty]=useState(false)
  const [busy,setBusy]=useState(false)
  const readVersion=useRef(0)
  const writeVersion=useRef(0)
  const readCheckIns=useCallback(async()=>{
    const mutation=writeVersion.current
    const request=++readVersion.current
    const incoming=await getMeetingCheckIns(occ.meeting.id,occ.date)
    if(request===readVersion.current&&mutation===writeVersion.current)setRows(previous=>reconcileRows(previous,incoming))
  },[occ.meeting.id,occ.date])
  useVisiblePolling(readCheckIns,3000)
  useEffect(()=>{
    if(draftDirty)return
    setRatings(saved?{head:saved.head,heart:saved.heart,hands:saved.hands}:emptyRatings)
    setNote(saved?.note||'')
  },[entryDate,me.id,saved?.rev,draftDirty])
  const currentSaved=saved
  const unchanged=!!currentSaved&&ratings.head===currentSaved.head&&ratings.heart===currentSaved.heart&&ratings.hands===currentSaved.hands&&note===currentSaved.note
  const hasContent=ratings.head!==null||ratings.heart!==null||ratings.hands!==null||!!note.trim()
  const save=async()=>{
    setBusy(true)
    writeVersion.current++
    try{
      const result=await saveMeetingCheckIn({...where(occ),occurrenceDate:entryDate,meetingDate:occ.date,...ratings,note,rev:currentSaved?.rev})
      setRows(previous=>{
        const next=previous.filter(row=>row.id!==result.id).concat(result)
        next.sort((a,b)=>b.occurrenceDate.localeCompare(a.occurrenceDate)||occ.attendees.findIndex(person=>person.id===a.ownerId)-occ.attendees.findIndex(person=>person.id===b.ownerId))
        return reconcileRows(previous,next)
      })
      setDraftDirty(false)
    }catch(error:any){onError(error.message||'Could not save this check-in.')}
    finally{setBusy(false)}
  }
  const [firstAttendee, secondAttendee] = oneOnOneAttendeeIds(occ, me.id)
  const renderRating = (key: keyof CheckInRatings) => {
    const label = key === 'head' ? 'Head' : key === 'heart' ? 'Heart' : 'Hands'
    return <label className="meeting-checkin__field" key={key}>
      <span>{label}</span>
      <select className={`select meeting-checkin__rating meeting-checkin__rating--${ratingTone(ratings[key])}`}
        aria-label={`${label} rating`} value={ratings[key] ?? ''} disabled={busy}
        onChange={event => {
          const value = event.target.value
          setDraftDirty(true)
          setRatings(current => ({...current, [key]: value ? Number(value) : null}))
        }}>
        <option value="">Not rated</option>
        {ratingOptions.map(option => <option className={`meeting-checkin__option meeting-checkin__option--${ratingTone(option.value)}`} key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  }
  return <section className="meeting-checkin" aria-label="Head, Heart, and Hands check-in">
    <div className="meeting-checkin__intro"><h3>Your check-in</h3><p className="muted">Rate each area from 1 to 5 and add a note about how you are doing. You can enter ratings for an earlier date.</p></div>
    <div className="meeting-checkin__form">
      <label className="meeting-checkin__date"><span>Check-in date</span><input className="input" type="date" max={occ.date} value={entryDate} disabled={busy} onChange={event=>{setDraftDirty(false);setEntryDate(event.target.value||occ.date)}}/></label>
      {renderRating('head')}
      {renderRating('heart')}
      <div className="meeting-checkin__hands-save">
        {renderRating('hands')}
        <button type="button" className="btn btn--primary" onClick={()=>void save()} disabled={busy||(!hasContent&&!currentSaved)||unchanged}>{busy?'Saving…':currentSaved?'Save changes':'Save check-in'}</button>
      </div>
      <label className="meeting-checkin__note"><span>How are you doing?</span><VoiceDictationTextarea className="textarea" maxLength={1000} value={note} disabled={busy} onChange={event=>{setDraftDirty(true);setNote(event.target.value)}} placeholder="Add a note for the people in this meeting."/></label>
      <span className="field__hint meeting-checkin__note-count">{note.length}/1,000</span>
    </div>
    <MeetingCheckInHistory key={JSON.stringify([firstAttendee, secondAttendee])} occ={occ} rows={rows} firstAttendee={firstAttendee} secondAttendee={secondAttendee}/>
  </section>
}

function MeetingCheckInHistory({occ, rows, firstAttendee, secondAttendee}: {
  occ: MeetingOccurrence; rows: MeetingCheckIn[]; firstAttendee?: string; secondAttendee?: string
}) {
  const {companyId, id: meetingId} = occ.meeting
  const {date} = occ
  const [earlier, setEarlier] = useState<{rows: MeetingCheckIn[]; incomplete: boolean} | null>(null)

  useEffect(() => {
    if (!firstAttendee || !secondAttendee) return
    let active = true
    getEarlierOneOnOneCheckIns(companyId, meetingId, date, [firstAttendee, secondAttendee])
      .then(result => { if (active) setEarlier(result) })
      .catch(() => { if (active) setEarlier({rows: [], incomplete: true}) })
    return () => { active = false }
  }, [companyId, meetingId, date, firstAttendee, secondAttendee])

  const history = [...rows, ...(earlier?.rows ?? [])].sort((a, b) => b.occurrenceDate.localeCompare(a.occurrenceDate))
  const loading = !!firstAttendee && !!secondAttendee && earlier === null

  return <div className="meeting-checkin__history">
    <h3>History through {fmtDate(date)}</h3>
    {history.map(row => <article className="meeting-checkin__person" key={row.id}>
      <div className="meeting-checkin__history-head">
        <strong><PersonName name={row.ownerName} id={row.ownerId}/></strong>
        <span className="muted">{fmtDate(row.occurrenceDate)}</span>
      </div>
      <div className="meeting-checkin__badges">
        {(['head', 'heart', 'hands'] as const).map(key => <span className={`meeting-checkin__badge meeting-checkin__badge--${ratingTone(row[key])}`} key={key}>
          {key === 'head' ? 'Head' : key === 'heart' ? 'Heart' : 'Hands'}: {row[key] ?? '—'}
        </span>)}
      </div>
      {row.note && <p>{row.note}</p>}
    </article>)}
    {loading && <p className="muted" role="status">Loading earlier check-ins…</p>}
    {earlier?.incomplete && <p className="muted" role="status">Some earlier check-ins could not load.</p>}
    {!history.length && !loading && !earlier?.incomplete && <p className="muted">No check-ins saved yet.</p>}
  </div>
}

function TodosCard({ occ, onChange, onError }: CardProps) {
  const {me}=useApp()
  const today=useToday()
  const [editingItem,setEditingItem]=useState<Todo|null| 'new'>(null)
  const [mine,setMine]=useState(false)
  const [overdueOnly,setOverdueOnly]=useState(false)
  const [showDone,setShowDone]=useState(false)
  const [sort,setSort]=useState<'due'|'due-desc'|'owner'|'owner-desc'>('due')
  const toggle = async (todo: Todo) => {
    try { await toggleTodoCompletion(todo, occ.meeting.companyId); onChange() } catch (e: any) { onError(e.message) }
  }
  const visible=occ.todos
    .filter(todo=>(!mine||todoAssignedTo(todo,me.id))&&(!overdueOnly||isOverdue(todo,today)))
    .sort((a,b)=>sort==='owner'?compareNames(todoAssigneeLabel(a),todoAssigneeLabel(b)):sort==='owner-desc'?compareNames(todoAssigneeLabel(b),todoAssigneeLabel(a)):compareDates(a.dueDate,b.dueDate,sort==='due-desc'))
  const open=visible.filter(todo=>todo.status==='open')
  const done=visible.filter(todo=>todo.status==='done')
  const sortButton=(key:'due'|'owner',reverse:'due-desc'|'owner-desc',label:string)=>{
    const active=sort===key||sort===reverse
    return <button type="button" key={key} aria-pressed={active} title={active&&sort===reverse?'Reverse order':'Sort by '+label.toLowerCase()} onClick={()=>setSort(current=>current===key?reverse:key)}>{label}{active&&<span aria-hidden="true"> {sort===key?'↑':'↓'}</span>}</button>
  }
  return (
    <div className="card card__body--flush" style={{ marginBottom: 12 }}>
      <div className="card__head"><h2>Action Items</h2><button className="btn btn--primary" onClick={()=>setEditingItem('new')}>+ Action Item</button></div>
      <div className="list-toolbar action-item-toolbar" aria-label="Private action item filters and sorting">
        <div className="seg" role="group" aria-label="Sort action items">{[sortButton('due','due-desc','Date'),sortButton('owner','owner-desc','Name')]}</div>
        <div className="seg" role="group" aria-label="Scope"><button aria-pressed={!mine} onClick={()=>setMine(false)}>Team</button><button aria-pressed={mine} onClick={()=>setMine(true)}>Mine</button></div>
        <button className="btn" aria-pressed={overdueOnly} onClick={()=>setOverdueOnly(value=>!value)}>Overdue</button>
        <button className="btn" aria-pressed={showDone} onClick={()=>setShowDone(value=>!value)}>{showDone?'Hide done':`Show done${done.length?` (${done.length})`:''}`}</button>
      </div>
      <div className="rows">
        {occ.todos.length===0?<Empty title="No action items">Add a seven-day commitment for someone in this meeting.</Empty>:open.length===0?<Empty title={overdueOnly?'No overdue action items match this scope':"Everything's done"}/>:open.map(todo=><TodoRow key={todo.id} todo={todo} onToggle={()=>toggle(todo)} onEdit={()=>setEditingItem(todo)}/>)}
      </div>
      {showDone&&done.length>0&&<div className="card"><div className="card__head"><h3>Done</h3><span className="card__end mono faint">{done.length}</span></div><div className="card__body--flush"><div className="rows">{done.map(todo=><TodoRow key={todo.id} todo={todo} onToggle={()=>toggle(todo)} onEdit={()=>setEditingItem(todo)}/>)}</div></div></div>}
      {editingItem&&<TodoModal initial={editingItem==='new'?null:editingItem} companyId={occ.meeting.companyId} meetingScope={where(occ)} team={occ.attendees} defaultOwnerId={me.id} defaultOwnerName={me.name} onClose={()=>setEditingItem(null)} onSaved={()=>{setEditingItem(null);onChange()}}/>}
    </div>
  )
}

function HeadlinesCard({ occ, onChange, onError }: CardProps) {
  const [editingItem,setEditingItem]=useState<Headline|null>(null)
  const [dropFor,setDropFor]=useState<Headline|null>(null)
  const [addingPermanent,setAddingPermanent]=useState<boolean|null>(null)
  const [detail,setDetail]=useState<Headline|null>(null)
  const [sort,setSort]=useState('newest')
  const [permanentSort,setPermanentSort]=useState('newest')
  const mark = async (id: string, read: boolean) => {
    try { await markHeadlineRead([id], read); onChange() } catch (e: any) { onError(e.message) }
  }
  const isPermanent=(headline:Headline)=>headline.permanent??/PERMANENT AGENDA ITEM/i.test(headline.body)
  const ordered=(rows:Headline[],order:string)=>[...rows].sort((a,b)=>order==='owner'?((a.ownerName||a.createdByName).localeCompare(b.ownerName||b.createdByName)):order==='owner-desc'?((b.ownerName||b.createdByName).localeCompare(a.ownerName||a.createdByName)):order==='oldest'?a.createdAt.localeCompare(b.createdAt):b.createdAt.localeCompare(a.createdAt))
  const permanentRows=ordered(occ.headlines.filter(isPermanent),permanentSort)
  const newRows=ordered(occ.headlines.filter(headline=>!isPermanent(headline)),sort)
  const linkLabel=(headline:Headline)=>!headline.sourceLabel?.trim()||headline.sourceLabel.trim().toLowerCase()==='open source'?'Open link':headline.sourceLabel.trim()
  const row=(headline:Headline)=> <div className={'rowitem headline-row rowitem--clickable'+(headline.readDate?' rowitem--done':'')} key={headline.id}>
      <input type="checkbox" aria-label={`${headline.readDate?'Mark unread':'Mark read'}: ${headline.body}`} disabled={!!headline.readOnly} checked={!!headline.readDate} onChange={event=>void mark(headline.id,!event.target.checked)}/>
    <div className="rowitem__owner"><Avatar name={headline.ownerName||headline.createdByName} id={headline.ownerId||headline.createdByName} sm/><PersonName name={headline.ownerName||headline.createdByName} id={headline.ownerId}/></div>
    <time className="headline-date muted" dateTime={headline.createdAt?.slice(0,10)}>{headline.createdAt?fmtDate(headline.createdAt.slice(0,10)):'—'}</time>
    <div className="rowitem__main"><div className="rowitem__title"><button type="button" className="rowitem__title-link headline-preview" onClick={()=>setDetail(headline)}>{headline.body}</button></div></div>
    <div className="rowitem__end">
      {headline.sourceUrl&&/^https?:\/\//i.test(headline.sourceUrl)&&<a className="btn btn--sm" href={headline.sourceUrl} target="_blank" rel="noopener noreferrer">{linkLabel(headline)}</a>}
      {!headline.readOnly&&!occ.cancelled&&!occ.meeting.archivedAt&&<button className="btn btn--sm" onClick={()=>setDropFor(headline)}>Drop to Issues</button>}
      <button className="btn btn--sm" disabled={!!headline.readOnly} onClick={()=>setEditingItem(headline)}>Edit</button>
    </div>
  </div>
  return (
    <div>
      <section className="card permanent-headlines" aria-label="Permanent headlines">
        <div className="card__head headline-ribbon"><h2>Permanent headlines</h2><label className="sort-control">Sort permanent headlines<select className="select" value={permanentSort} onChange={event=>setPermanentSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="owner">Owner A–Z</option><option value="owner-desc">Owner Z–A</option></select></label><button className="btn btn--sm" onClick={()=>setAddingPermanent(true)}>+ Permanent headline</button></div>
        {permanentRows.length? <div className="card card__body--flush"><div className="rows">{permanentRows.map(row)}</div></div>:<p className="muted">No permanent headlines for this meeting.</p>}
      </section>
      <div className="card__head headline-ribbon headline-new-ribbon"><h2>New headlines</h2><label className="sort-control">Sort new headlines<select className="select" value={sort} onChange={event=>setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="owner">Owner A–Z</option><option value="owner-desc">Owner Z–A</option></select></label><button className="btn btn--sm" onClick={()=>setAddingPermanent(false)}>+ Headline</button></div>
      {newRows.length?<div className="card card__body--flush"><div className="rows">{newRows.map(row)}</div></div>:<div className="card"><Empty title="No headlines">News for the people in this meeting.</Empty></div>}
      {addingPermanent!==null&&<Modal title={addingPermanent?'Permanent headline':'New headline'} onClose={()=>setAddingPermanent(null)}><HeadlineForm companyId={occ.meeting.companyId} meetingScope={where(occ)} permanentDefault={addingPermanent} onCancel={()=>setAddingPermanent(null)} onDone={()=>{setAddingPermanent(null);onChange()}}/></Modal>}
      {editingItem&&<Modal title="Edit headline" onClose={()=>setEditingItem(null)}><HeadlineForm initial={editingItem} companyId={occ.meeting.companyId} onCancel={()=>setEditingItem(null)} onDone={()=>{setEditingItem(null);onChange()}}/></Modal>}
      {dropFor&&<DropToIssueModal origin={{kind:'headline',id:dropFor.id,label:dropFor.body}} suggestedTitle={dropFor.body} scope={where(occ)} onClose={()=>setDropFor(null)} onDone={onChange}/>}
      {detail&&<Modal title="Headline details" onClose={()=>setDetail(null)}><p className="muted"><PersonName name={detail.createdByName}/>{detail.createdAt?` · ${fmtDate(detail.createdAt.slice(0,10))}`:''}</p><div className="detail-body">{detail.body}</div>{detail.details&&<section aria-label="Headline detail body"><h3>Details</h3><div className="detail-body" style={{whiteSpace:'pre-wrap'}}>{detail.details}</div></section>}{detail.sourceUrl&&/^https?:\/\//i.test(detail.sourceUrl)&&<a className="btn" href={detail.sourceUrl} target="_blank" rel="noopener noreferrer">{linkLabel(detail)}</a>}{!detail.readOnly&&<button className="btn" onClick={()=>{setEditingItem(detail);setDetail(null)}}>Edit headline</button>}</Modal>}
    </div>
  )
}
