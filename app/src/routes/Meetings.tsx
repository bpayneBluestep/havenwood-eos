import LiveMeetings from '../meetings/LiveMeetings'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { ApiError, getMeetings, saveMeeting, getMeetingTypes, liveSessionAction } from '../api'
import type { Meeting, MeetingFreq, Person, Recurrence } from '../api'
import { useApp } from '../state'
import { Avatar, Empty, ErrorBanner, Loading, Modal, fmtDate, firstLast, todayIso } from '../lib/ui'

/*
 * Private meetings — 1:1s and huddles. Unlike the company L10, a meeting and
 * everything raised in it is visible to its attendees only, even when other
 * people can see the same company. The server enforces that; this page only
 * lists what it was given.
 */
export default function Meetings() {
  const { company } = useApp()
  const [liveOpen,setLiveOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [addingMeetingTypeId, setAddingMeetingTypeId] = useState<string | undefined>()
  const [scheduledOpen,setScheduledOpen]=useState(false)
  const nav = useNavigate()
  const location = useLocation()
  const lobbyKey = (location.state as { meetingsLobby?: number } | null)?.meetingsLobby || 0
  const requestedSessionId = lobbyKey
    ? undefined
    : new URLSearchParams(location.search).get('session') || undefined

  const closeAdding = () => { setAdding(false); setAddingMeetingTypeId(undefined) }

  return (
    <div className="page">
      {!liveOpen&&<div className="page__head">
        <div>
          <h1>Meetings</h1>
          <div className="page__sub">
            Start or join one live meeting for this team. Open Scheduled meetings to manage private meeting dates.
          </div>
        </div>
        {!liveOpen && <div className="page__actions">
          <Link className="btn" to={`/archive?team=${encodeURIComponent(company.id)}`}>Archive</Link>
          <button className="btn" onClick={()=>setScheduledOpen(true)}>Scheduled meetings</button>
          <button className="btn btn--primary" onClick={() => {setAddingMeetingTypeId(undefined);setAdding(true)}}>+ Schedule meeting</button>
        </div>}
      </div>}

      <LiveMeetings key={`${company.id}:${lobbyKey}`} companyId={company.id} onActiveChange={setLiveOpen}
        onPrivateMeetingTypeSelected={typeId=>{setAddingMeetingTypeId(typeId);setAdding(true)}}
        onMeetingPreview={type=>nav(`/meetings/preview?${new URLSearchParams({team:company.id,type})}`)}
        requestedSessionId={requestedSessionId}/>
      {scheduledOpen && <ScheduledMeetings key={company.id} companyId={company.id} onClose={() => setScheduledOpen(false)} />}

      {adding && (
        <Modal title={addingMeetingTypeId?'Start private meeting':'New meeting'} onClose={closeAdding}>
          <MeetingForm
            initialMeetingTypeId={addingMeetingTypeId}
            startImmediately={!!addingMeetingTypeId}
            onDone={(m,sessionId,date) => { closeAdding(); nav(`/meetings/${encodeURIComponent(m.id)}${date?`?date=${encodeURIComponent(date)}${sessionId?`&session=${encodeURIComponent(sessionId)}`:''}`:''}`) }}
            onCancel={closeAdding}
          />
        </Modal>
      )}
    </div>
  )
}

export function freqLabel(r: Recurrence): string {
  if (r.freq === 'weekly') return 'Weekly'
  if (r.freq === 'biweekly') return 'Every 2 weeks'
  if (r.freq === 'monthly') return 'Monthly'
  return 'One-time'
}

function formatMeetingTime(value: string): string {
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match) return value
  const date = new Date(2000, 0, 1, Number(match[1]), Number(match[2]))
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
}

function localTimeNow(): string {
  const now=new Date()
  return `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`
}

/*
 * Create or edit a meeting series. Attendees come from the company roster
 * (everyone with access to this company); the server re-checks every one.
 */
export function MeetingForm({
  meeting, roster, initialMeetingTypeId, startImmediately, onDone, onCancel,
}: {
  meeting?: Meeting
  roster?: Person[]
  initialMeetingTypeId?: string
  startImmediately?: boolean
  onDone: (m: Meeting, sessionId?: string, date?: string) => void
  onCancel?: () => void
}) {
  const { company, team, companies, teams } = useApp()
  const [selectedTeamId,setSelectedTeamId]=useState(meeting?.companyId || company.id)
  const people=meeting ? (roster || teams?.[selectedTeamId] || team) : (teams?.[selectedTeamId] || (selectedTeamId===company.id?team:[]))
  const [types,setTypes]=useState<import('../../../platform/meetingTypes').MeetingType[]|null>(null)
  const [meetingTypeId,setMeetingTypeId]=useState(initialMeetingTypeId || meeting?.meetingTypeId || '')
  const selectableTypes=types?.filter(type=>!type.templateOnly)
  const selectedType=selectableTypes?.find(type=>type.id===meetingTypeId)
  const title=selectedType?.name || (meeting && !meetingTypeId ? meeting.title : '')
  useEffect(()=>{let active=true;setTypes(null);getMeetingTypes(selectedTeamId).then(catalog=>{if(active){const selectable=catalog.types.filter(type=>!type.templateOnly);setTypes(catalog.types);setMeetingTypeId(current=>selectable.some(type=>type.id===current)?current:(meeting&&!meeting.meetingTypeId?'':selectable.find(type=>type.id==='l10')?.id || selectable[0]?.id || ''))}}).catch(error=>{if(active)setErr(error.message)});return()=>{active=false}},[selectedTeamId,meeting])
  const [freq, setFreq] = useState<MeetingFreq>(meeting?.recurrence.freq || (startImmediately?'none':'weekly'))
  const [start, setStart] = useState(meeting?.recurrence.start || todayIso())
  const [startTime, setStartTime] = useState(meeting?.recurrence.startTime || (startImmediately?localTimeNow():''))
  const [until, setUntil] = useState(meeting?.recurrence.until || '')
  const [ids, setIds] = useState<string[]>(
    meeting ? meeting.attendees.map(a => a.id) : people.map(person=>person.id),
  )
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [createdMeeting, setCreatedMeeting] = useState<{meeting: Meeting; date: string} | null>(null)
  const [duplicate, setDuplicate] = useState<{id: string; date?: string} | null>(null)
  const submitting = useRef(false)

  const toggle = (id: string) => setIds(cur => (cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]))

  const submit = async (preview = false) => {
    if (submitting.current) return
    setDuplicate(null)
    if (!title.trim()) { setErr('A meeting needs a title.'); return }
    if (!ids.length) { setErr('Invite at least one person.'); return }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) { setErr('Choose a start time.'); return }

    async function saveAndOpen() {
      const date = createdMeeting?.date || (startImmediately ? todayIso() : start)
      const startLive=startImmediately&&!preview
      const m = createdMeeting?.meeting || await saveMeeting({
        id: meeting?.id,
        companyId: meeting ? undefined : selectedTeamId,
        meetingTypeId: meetingTypeId || undefined,
        title: title.trim(),
        attendeeIds: ids,
        recurrence: { freq, start: date, startTime: startImmediately ? localTimeNow() : startTime, until },
        rev: meeting?.rev,
        ...(startLive ? { startNow: true } : {}),
      })
      if (startLive) {
        if (!createdMeeting) setCreatedMeeting({ meeting: m, date })
        const session = await liveSessionAction({
          companyId: m.companyId, meetingId: m.id, date, command: 'start', meetingTypeId: meetingTypeId || undefined,
        })
        onDone(m, session.id, date)
      } else if(preview) onDone(m,undefined,date)
      else onDone(m)
    }

    submitting.current = true
    setBusy(true)
    setErr(null)
    try {
      // Protect saves opened from multiple tabs in the same browser.
      if (navigator.locks?.request) {
        await navigator.locks.request(`tenk:meeting:${selectedTeamId}`, {ifAvailable: true}, async lock => {
          if (!lock) throw new Error('A meeting is being saved in another tab. Try again when that save finishes.')
          await saveAndOpen()
        })
      } else await saveAndOpen()
    } catch (error) {
      if (error instanceof ApiError && error.code === 'DUPLICATE_MEETING' && typeof error.current?.id === 'string') {
        setDuplicate({ id: error.current.id, date: error.current.duplicateDate })
      }
      setErr((error as Error).message)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <>
      <ErrorBanner error={err} onDismiss={() => {setErr(null);setDuplicate(null)}} />
      {duplicate && <Link className="btn" onClick={onCancel}
        to={`/meetings/${encodeURIComponent(duplicate.id)}${duplicate.date ? `?date=${encodeURIComponent(duplicate.date)}` : ''}`}>
        Open existing meeting
      </Link>}
      <div className="row2"><div className="field"><label htmlFor="schedule-team">Team</label><select id="schedule-team" aria-label="Meeting team" className="select" value={selectedTeamId} disabled={!!meeting||busy||!!createdMeeting} onChange={event=>{const id=event.target.value;setSelectedTeamId(id);setIds((teams?.[id] || (id===company.id?team:[])).map(person=>person.id));setMeetingTypeId('');setErr(null)}}>{companies.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}</select></div><div className="field"><label htmlFor="schedule-type">Meeting type</label><select id="schedule-type" aria-label="Scheduled meeting type" className="select" value={meetingTypeId} disabled={!types||busy||!!createdMeeting} onChange={event=>setMeetingTypeId(event.target.value)}>{meeting&&!meeting.meetingTypeId&&<option value="">Existing custom meeting</option>}{!types&&<option value="">Loading meeting types…</option>}{selectableTypes?.map(type=><option key={type.id} value={type.id}>{type.name}</option>)}</select></div></div>
      <div className="field"><label htmlFor="m-title">Title</label><input id="m-title" className="input" value={title} readOnly/><div className="field__hint">The title comes from the selected meeting type.</div></div>
      {!startImmediately&&<div className="field">
        <label htmlFor="m-freq">Repeats</label>
        <select id="m-freq" className="select" value={freq} onChange={e => setFreq(e.target.value as MeetingFreq)}>
          <option value="none">Does not repeat</option>
          <option value="weekly">Weekly</option>
          <option value="biweekly">Every 2 weeks</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>}
      {!startImmediately&&<div style={{ display: 'flex', gap: 10 }}>
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor="m-start">{freq === 'none' ? 'Date' : 'First meeting'}</label>
          <input id="m-start" type="date" className="input" value={start} onChange={e => setStart(e.target.value)} />
        </div>
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor="m-start-time">Start time</label>
          <input id="m-start-time" type="time" className="input" value={startTime} onChange={e => setStartTime(e.target.value)} required />
        </div>
        {freq !== 'none' && (
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="m-until">Ends (optional)</label>
            <input id="m-until" type="date" className="input" value={until} onChange={e => setUntil(e.target.value)} />
          </div>
        )}
      </div>}
      <fieldset className="field" style={{ border: 0, padding: 0, margin: '0 0 12px' }}>
        <legend style={{ fontWeight: 600, marginBottom: 6 }}>Attendees</legend>
        <div className="field__hint" style={{ marginBottom: 6 }}>
          {startImmediately?'Choose who can join this private meeting. Only checked people can see it.':'The selected team’s members are selected automatically for a new meeting. Adjust the attendees as needed. Only checked people can see this scheduled meeting and its private follow-ups.'}
        </div>
        <div style={{ maxHeight: 220, overflowY: 'auto' }}>
          {people.map(p => (
            <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
              <input type="checkbox" disabled={busy||!!createdMeeting} checked={ids.includes(p.id)} onChange={() => toggle(p.id)} />
              <Avatar name={p.name} id={p.id} sm />
              {firstLast(p)}
            </label>
          ))}
        </div>
      </fieldset>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        {onCancel && <button className="btn" onClick={onCancel} disabled={busy}>Cancel</button>}
        {startImmediately&&meetingTypeId==='one-on-one'&&<button type="button" className="btn"
          onClick={()=>void submit(true)} disabled={busy || !types || !title.trim() || !startTime}>Save and preview</button>}
        <button className="btn btn--primary" onClick={()=>void submit()} disabled={busy || !types || !title.trim() || !startTime}>
          {busy ? (startImmediately?'Starting…':'Saving…') : startImmediately?(createdMeeting?'Retry start':'Start private meeting'):meeting ? 'Save meeting' : 'Create meeting'}
        </button>
      </div>
    </>
  )
}


function ScheduledMeetings({companyId, onClose}: {companyId: string; onClose: () => void}) {
  const [rows, setRows] = useState<Meeting[] | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    getMeetings(companyId, false)
      .then(result => { if (active) setRows(result.rows) })
      .catch(err => { if (active) setError(err.message || 'Could not load meetings.') })
    return () => { active = false }
  }, [companyId, retry])

  return (
    <Modal title="Scheduled private meetings" onClose={onClose}>
      {error ? (
        <div role="alert">
          {error} <button className="btn" onClick={() => { setError(''); setRetry(n => n + 1) }}>Retry</button>
        </div>
      ) : !rows ? (
        <Loading what="Loading meetings" />
      ) : rows.length === 0 ? (
        <div className="card">
          <Empty title="No meetings yet">
            Start a 1:1 or a huddle. Its to-dos, issues and headlines stay with the people in it.
          </Empty>
        </div>
      ) : (
        <div className="card card__body--flush">
          <div className="rows">
            {rows.map(m => (
              <div className={'rowitem' + (m.archivedAt ? ' rowitem--done' : '')} key={m.id}>
                <div className="rowitem__main">
                  <div className="rowitem__title">
                    <Link to={`/meetings/${encodeURIComponent(m.id)}`}>{m.title}</Link>
                    <span className="pill pill--muted">{freqLabel(m.recurrence)}</span>
                  </div>
                  <div className="rowitem__meta">
                    <span>{m.attendees.map(a => firstLast({ name: a.name }) || 'Unknown').join(', ')}</span>
                    {m.nextDate && <span>next {fmtDate(m.nextDate)}{m.recurrence.startTime ? ` · ${formatMeetingTime(m.recurrence.startTime)}` : ''}</span>}
                    {m.archivedAt && <span>archived</span>}
                  </div>
                </div>
                <div className="rowitem__end">
                  {m.attendees.slice(0, 4).map(a => <Avatar key={a.id} name={a.name} id={a.id} sm />)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  )
}
