import ArchiveItemButton from '../components/ArchiveItemButton'
import {rowEditor} from '../lib/rowEditor'
import {compareNames, compareDates, isOverdue} from '../lib/listModel'
import {useToday} from '../lib/useToday'
import QuickCreateButtons from '../components/QuickCreateButtons'
import FollowupContext from '../meetings/FollowupContext'
import { useCallback, useEffect, useRef, useState } from 'react'
import { getMeetingOccurrence, getTodos, peekTodos, saveTodo, setTodoDueDate, toggleTodoCompletion } from '../api'
import type {PersonRef, Todo} from '../api'
import { useApp } from '../state'
import {
  Avatar, Empty, ErrorBanner, Loading, Modal, PersonName, RowMenu,
  dueClass, fmtDate, plusDaysIso,
} from '../lib/ui'
import AssigneePicker from '../components/AssigneePicker'
import TodoAssignees from '../components/TodoAssignees'
import {storedTodoAssignees, todoAssigneeIds, todoAssigneeLabel} from '../../../platform/todoAssignees'
import { DropToIssueModal } from '../components/DropToIssue'
import CadenceBuilder, {recurrencePayload} from '../components/CadenceBuilder'
import type {ItemRecurrence} from '../../../platform/itemRecurrence'
import {recurrenceLabel} from '../../../platform/itemRecurrence'
import {useVisiblePolling} from '../lib/useVisiblePolling'
import {useLiveSectionActive,useLiveSectionPreload} from '../meetings/LiveSectionContext'
import AssignedTeamsField from '../components/AssignedTeamsField'
import {reconcileRows} from '../lib/reconcileRows'
import {VoiceDictationInput, VoiceDictationTextarea} from '../components/VoiceDictation'

function actionItemsVisibleOnTeam(rows:Todo[]|undefined,teamId:string):Todo[]|undefined {
  return rows?.filter(row=>!row.personal&&(!row.meetingId||row.assignedTeamIds?.includes(teamId)))
}

/*
 * Seven-day action items. The server owns the +7 default, because that horizon is
 * doctrine rather than a preference — anything longer should be a Rock or a
 * milestone, and the default is where that discipline gets enforced.
 *
 * Personal action items are private to their owner and never appear in the Tactical meeting.
 */
export default function Todos({embedded=false,companyId,initialRows}:{embedded?:boolean;companyId?:string;initialRows?:Todo[]}) {
  const { company, team:currentTeam,teams, me } = useApp()
  const targetCompanyId=companyId||company.id
  const team=teams?.[targetCompanyId]||(targetCompanyId===company.id?currentTeam:[])
  const [mine, setMine] = useState(false)
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [sort, setSort] = useState('due')
  const today = useToday()
  const [showDone, setShowDone] = useState(false)
  const [trackRange,setTrackRange]=useState<import('../../../platform/todoTrackRecord').TrackRecordRange>('3m')
  const requestVersion=useRef(0)
  const [trackRecord,setTrackRecord]=useState<import('../../../platform/todoTrackRecord').TrackRecordRow[]|null>(null)
  const [rows, setRows] = useState<Todo[] | null>(()=>actionItemsVisibleOnTeam(initialRows,targetCompanyId)?.filter(row=>row.status==='open')||(!embedded && peekTodos(targetCompanyId, false, 'open', '3m')?.rows)||null)
  const [err, setErr] = useState<string | null>(null)
  const [savingStatus, setSavingStatus] = useState<Set<string>>(() => new Set())
  const [editing, setEditing] = useState<Todo | 'new' | null>(null)
  const [dropFor, setDropFor] = useState<Todo | null>(null)
  const sectionActive=useLiveSectionActive('todos')
  const preloadInactive=useLiveSectionPreload()
  const preloadAtMount=useRef(preloadInactive&&!sectionActive).current

  useEffect(()=>{if(embedded&&initialRows)setRows(previous=>reconcileRows(previous,(actionItemsVisibleOnTeam(initialRows,targetCompanyId)||[]).filter(row=>row.status==='open')))},[embedded,initialRows,targetCompanyId])

  const load = useCallback(async () => {
    const version=++requestVersion.current
    setErr(null)
    const request=embedded?getTodos(targetCompanyId,mine,showDone?undefined:'open',trackRange,true):getTodos(targetCompanyId,mine,showDone?undefined:'open',trackRange)
    try {const result=await request;if(version===requestVersion.current){setRows(previous=>reconcileRows(previous,embedded?actionItemsVisibleOnTeam(result.rows,targetCompanyId)||[]:result.rows));setTrackRecord(result.trackRecord?.rows || null)}}
    catch(e){if(version===requestVersion.current)setErr(e instanceof Error?e.message:String(e))}
  }, [targetCompanyId, mine, showDone,trackRange,embedded])
  const latestLoad = useRef(load)
  latestLoad.current = load

  useEffect(() => { if(!embedded){const cached=peekTodos(targetCompanyId, mine, showDone?undefined:'open', trackRange);setRows(cached?.rows||null);setTrackRecord(cached?.trackRecord?.rows||null);void load()}else if(preloadAtMount&&!initialRows){void load()} return()=>{++requestVersion.current} }, [load,embedded,preloadAtMount,initialRows,targetCompanyId,mine,showDone,trackRange])
  useVisiblePolling(load,10000,embedded&&sectionActive,!initialRows)

  const toggle = async (t: Todo) => {
    if (savingStatus.has(t.id)) return
    setSavingStatus(ids => new Set(ids).add(t.id))
    setErr(null)
    try {
      await toggleTodoCompletion(t, targetCompanyId)
      await latestLoad.current()
    } catch (error) {
      await latestLoad.current()
      setErr(error instanceof Error ? error.message : String(error))
    } finally {
      setSavingStatus(ids => {
        const pending = new Set(ids)
        pending.delete(t.id)
        return pending
      })
    }
  }

  const visible = (rows || []).filter(row => !overdueOnly || isOverdue(row, today)).sort((a, b) => sort === 'owner' ? compareNames(todoAssigneeLabel(a), todoAssigneeLabel(b)) : sort === 'owner-desc' ? compareNames(todoAssigneeLabel(b), todoAssigneeLabel(a)) : compareDates(a.dueDate, b.dueDate, sort === 'due-desc'))
  const open = visible.filter(row => row.status === 'open')
  const done = visible.filter(row => row.status === 'done')

  return (
    <div className={embedded?"meeting-action-items":"page"}>
      <div className="page__head">
        <div>
          {!embedded&&<h1>Action Items</h1>}
          <div className="page__sub">
            Seven-day commitments. If it takes longer than that, it wants to be a Rock.
          </div>
        </div>

      </div>

      <section className="action-track-record" aria-label="Action item on-time rates">
        <div className="action-track-record__head"><strong>On-time completion</strong><div className="seg" aria-label="Completion rate period">{([['all','All time'],['3m','Last 3 months'],['1m','Last 1 month']] as const).map(([value,label])=><button key={value} className={trackRange===value?'active':''} aria-pressed={trackRange===value} onClick={()=>setTrackRange(value)}>{label}</button>)}</div></div>
        <p className="muted">Based on due dates. Includes overdue open items. — means no scored items.</p>
        <div className="action-track-record__members">{(trackRecord || team.map(member=>({id:member.id,name:member.name,onTime:0,scored:0,unscored:0,rate:null}))).map(member=><div className="action-track-record__member" key={member.id} title={`${member.name}: ${member.onTime} on time / ${member.scored} scored action items. ${member.unscored} unscored. Includes archived completions; excludes personal and private meeting items.`}><Avatar name={member.name} id={member.id}/><span className="action-track-record__name"><PersonName name={member.name} id={member.id}/></span><strong className="mono">{member.rate===null?'—':`${Math.round(member.rate*100)}%`}</strong></div>)}</div>
      </section>

      <ErrorBanner error={err} onDismiss={() => setErr(null)} />

      <div className="list-toolbar action-item-toolbar" aria-label="Action item filters and sorting"><div className="seg" role="group" aria-label="Sort action items">{[{key:'due',reverse:'due-desc',label:'Date'},{key:'owner',reverse:'owner-desc',label:'Name'}].map(option=><button type="button" key={option.key} aria-pressed={sort===option.key||sort===option.reverse} title={option.key==='due'?(sort==='due-desc'?'Latest due date first':'Earliest due date first'):(sort==='owner-desc'?'Owner Z–A':'Owner A–Z')} onClick={()=>setSort(current=>current===option.key?option.reverse:option.key)}>{option.label}{(sort===option.key||sort===option.reverse)&&<span aria-hidden="true"> {sort===option.key?'↑':'↓'}</span>}</button>)}</div>
          <div className="seg" role="group" aria-label="Scope">
            <button aria-pressed={!mine} onClick={() => setMine(false)}>Team</button>
            <button aria-pressed={mine} onClick={() => setMine(true)}>Mine</button>
          </div>
          <button className="btn" aria-pressed={overdueOnly} onClick={() => setOverdueOnly(value => !value)}>Overdue</button>
          <button className="btn" aria-pressed={showDone} onClick={() => setShowDone(s => !s)}>
            {showDone ? 'Hide done' : 'Show done'}
          </button>
          <QuickCreateButtons companyId={targetCompanyId} onSaved={load}/>
      </div>

      {!rows ? (
        <Loading what="Loading action items" />
      ) : rows.length === 0 ? (
        <div className="card">
          <Empty title={mine ? 'Nothing on your list' : 'No open action items'}>
            Most action items are created by solving an issue in the Tactical meeting — that's the point of the list.
          </Empty>
        </div>
      ) : (
        <>
          <div className="card card__body--flush">
            <div className="rows">
              {open.map(t => (
                <TodoRow key={t.id} todo={t} savingStatus={savingStatus.has(t.id)} onToggle={() => toggle(t)} onEdit={() => setEditing(t)} onDrop={() => setDropFor(t)} />
              ))}
              {open.length === 0 && <Empty title={overdueOnly ? 'No overdue action items match this scope' : "Everything's done"} />}
            </div>
          </div>

          {showDone && done.length > 0 && (
            <div className="card">
              <div className="card__head"><h3>Done</h3><span className="card__end mono faint">{done.length}</span></div>
              <div className="card__body--flush">
                <div className="rows">
                  {done.map(t => (
                    <TodoRow key={t.id} todo={t} savingStatus={savingStatus.has(t.id)} onToggle={() => toggle(t)} onEdit={() => setEditing(t)} onDrop={() => setDropFor(t)} />
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {editing && (
        <TodoModal
          initial={editing === 'new' ? null : editing}
          companyId={targetCompanyId}
          team={team}
          defaultOwnerId={me.id}
          defaultOwnerName={me.name}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load() }}
        />
      )}

      {dropFor && (
        <DropToIssueModal
          origin={{ kind: 'todo', id: dropFor.id, label: dropFor.title }}
          suggestedTitle={dropFor.title}
          onClose={() => setDropFor(null)}
        />
      )}
    </div>
  )
}

export function TodoRow({
  todo, onToggle, onEdit, onDrop, showCompany, savingStatus,
}: {
  todo: Todo
  onToggle: () => void
  onEdit?: () => void
  onDrop?: () => void
  showCompany?: boolean
  savingStatus?: boolean
}) {
  const today = useToday()
  const overdue = isOverdue(todo,today)
  const isDone = todo.status === 'done'
  return (
    <div {...rowEditor(()=>onEdit?.(),!onEdit||!!todo.readOnly&&!todo.canEditDueDate)} className={'rowitem rowitem--clickable action-item-row' + (overdue ? ' action-item-row--overdue' : '') + (isDone ? ' rowitem--done' : '')}>
      <button
        className={'check' + (isDone ? ' check--on' : '')}
        disabled={savingStatus || (!!todo.readOnly && !todo.canSetStatus)} onClick={onToggle}
        aria-label={isDone ? `Mark "${todo.title}" not done` : `Mark "${todo.title}" done`}
      >
        ✓
      </button>
      <div className="rowitem__owner"><TodoAssignees todo={todo} compact/></div>
      <div className="rowitem__main">
        <div className="rowitem__title">
          {onEdit ? <button type="button" className="rowitem__title-link" onClick={onEdit}>{todo.title}</button> : todo.title}<FollowupContext hideOwner item={todo}/>
          {todo.personal && <span className="pill pill--muted" title="Only you can see this">personal</span>}
          {todo.recurrence && <span className="pill pill--muted" title={recurrenceLabel(todo.recurrence)}>{recurrenceLabel(todo.recurrence)}</span>}
          {todo.origin && todo.origin.kind === 'issue' && (
            <span className="pill pill--muted" title={todo.origin.label}>from issue</span>
          )}
        </div>
        <div className="rowitem__meta">
          {todo.dueDate && (
            <span className={dueClass(todo.dueDate, isDone)}>
              {todo.dueDate < plusDaysIso(0) && !isDone ? 'overdue — ' : 'due '}{fmtDate(todo.dueDate)}
            </span>
          )}
          {showCompany && todo.companyName && <span className="faint">{todo.companyName}</span>}
        </div>
      </div>
      {((onEdit && (!todo.readOnly || todo.canEditDueDate)) || (onDrop && !todo.readOnly)) && (
        <div className="rowitem__end">
          <RowMenu>
            {close => (
              <>
                {onEdit && (!todo.readOnly || todo.canEditDueDate) && <button onClick={() => { close(); onEdit() }}>{todo.readOnly ? 'Edit due date' : 'Edit action item'}</button>}
                {onDrop && !todo.readOnly && <button onClick={() => { close(); onDrop() }}>Drop to Issues</button>}
              </>
            )}
          </RowMenu>
        </div>
      )}
    </div>
  )
}

export function TodoModal({
  initial, companyId, meetingScope, team, defaultOwnerId, defaultOwnerName, onClose, onSaved, teamSelect,
}: {
  teamSelect?:React.ReactNode
  initial: Todo | null
  companyId: string
  meetingScope?:{meetingId:string;occurrenceDate:string}
  team: any[]
  defaultOwnerId: string
  defaultOwnerName: string
  onClose: () => void
  onSaved: () => void
}) {
  const {companies,itemTeamMapping,teams,team:currentTeam,company,me} = useApp()
  const privateMeetingScope=meetingScope||(initial?.meetingId?{meetingId:initial.meetingId,occurrenceDate:initial.occurrenceDate||''}:undefined)
  const [meetingAttendees, setMeetingAttendees] = useState<PersonRef[] | null>(meetingScope ? team : null)
  const [meetingAttendeesError, setMeetingAttendeesError] = useState<string | null>(null)
  const [title, setTitle] = useState(initial?.title || '')
  const [description, setDescription] = useState(initial?.description || '')
  const [assigneeIds, setAssigneeIds] = useState<string[]>(() => {
    const existing = initial ? todoAssigneeIds(initial) : []
    if (existing.length) return existing
    return defaultOwnerId ? [defaultOwnerId] : []
  })
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? (initial?.readOnly ? '' : plusDaysIso(7)))
  const [personal, setPersonal] = useState(!!initial?.personal)
  const [assignedTeamIds, setAssignedTeamIds] = useState<string[] | undefined>(initial?.assignedTeamIds ?? (privateMeetingScope?[]:[companyId]))
  const [recurring, setRecurring] = useState(!!initial?.recurrence)
  const [recurrence, setRecurrence] = useState<ItemRecurrence | null>(initial?.recurrence || null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const teamRoster = privateMeetingScope
    ? (meetingAttendees || [])
    : (teams?.[companyId] || (companyId === company.id ? currentTeam : team))
  const assigneePeople = [...new Map<string, PersonRef>([
    ...teamRoster,
    ...assigneeIds.map(id => teamRoster.find(person => person.id === id) || {id, name: (initial?.assigneeNames || [])[assigneeIds.indexOf(id)] || initial?.ownerName || id}),
  ].map(person => [person.id, person])).values()]

  useEffect(() => {
    if (!privateMeetingScope?.meetingId) { setMeetingAttendees(null); setMeetingAttendeesError(null); return }
    if (meetingScope) { setMeetingAttendees(team); setMeetingAttendeesError(null); return }
    if (!privateMeetingScope.occurrenceDate) { setMeetingAttendees([]); setMeetingAttendeesError('This meeting date is missing, so the attendee list cannot be loaded.'); return }
    let cancelled = false
    setMeetingAttendees(null)
    setMeetingAttendeesError(null)
    getMeetingOccurrence(privateMeetingScope.meetingId, privateMeetingScope.occurrenceDate)
      .then(occurrence => { if (!cancelled) setMeetingAttendees(occurrence.attendees || []) })
      .catch(error => { if (!cancelled) { setMeetingAttendees([]); setMeetingAttendeesError(error instanceof Error ? error.message : 'Could not load the meeting attendees.') } })
    return () => { cancelled = true }
  }, [privateMeetingScope?.meetingId, privateMeetingScope?.occurrenceDate, meetingScope, team])

  const readOnly = !!initial?.readOnly
  const dueDateOnly = readOnly && initial?.canEditDueDate === true
  const submit = async () => {
    if (readOnly && (!initial || !dueDateOnly || !dueDate || dueDate === initial.dueDate)) return
    if (!dueDateOnly) {
      if (!title.trim()) { setErr('A action item needs a title.'); return }
      if (!privateMeetingScope&&!personal&&!assignedTeamIds?.length) { setErr('Select at least one team where this action item can display.'); return }
    }
    setBusy(true); setErr(null)
    try {
      if (dueDateOnly && initial) {
        await setTodoDueDate({companyId, id:initial.id, rev:initial.rev, dueDate})
        onSaved()
        return
      }
      let schedule: ItemRecurrence | null = null
      try { schedule = recurrencePayload(recurring, recurrence) }
      catch (error: any) { setErr(error.message || 'Check the recurrence settings.'); setBusy(false); return }
      const due = schedule?.start || dueDate
      const stored = storedTodoAssignees(personal && !privateMeetingScope ? [me.id || assigneeIds[0] || ''] : assigneeIds, id => {
        const person = assigneePeople.find(member => member.id === id)
        return person?.name || (id === defaultOwnerId ? defaultOwnerName : '') || (id === me.id ? me.name : '')
      })
      await saveTodo({
        companyId, id: initial?.id, rev: initial?.rev,
        title: title.trim(), description, ownerId: stored.ownerId, ownerName: stored.ownerName, assigneeIds: stored.assigneeIds, dueDate: due, personal:privateMeetingScope?false:personal,
        ...(privateMeetingScope?privateMeetingScope:{}),
        recurrence: schedule,
        ...(!personal&&((!!privateMeetingScope&&itemTeamMapping)||(!privateMeetingScope&&!initial?.meetingId))?{assignedTeamIds}:{}),
      })
      onSaved()
    } catch (e: any) {
      setErr(e.message || 'Could not save.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={readOnly ? 'Action item details' : initial ? 'Edit action item' : 'New action item'}
      onClose={onClose}
      footer={
        <>
          <ArchiveItemButton companyId={companyId} type="todo" item={initial}
            busy={busy} setBusy={setBusy} setError={setErr} onArchived={onSaved}/>
          <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          {!readOnly && <button className="btn btn--primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>}
          {dueDateOnly && <button className="btn btn--primary" onClick={submit} disabled={busy || !dueDate || dueDate === initial?.dueDate}>{busy ? 'Saving…' : 'Save due date'}</button>}
        </>
      }
    >
      <ErrorBanner error={err} onDismiss={() => setErr(null)} />{teamSelect}
      <fieldset className="edit-fields" disabled={readOnly || busy}>
      <div className="field">
        <label htmlFor="t-title">Action Item</label>
        <VoiceDictationInput id="t-title" className="input" value={title} autoFocus onChange={e => setTitle(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="t-desc">Notes <span className="faint">(optional)</span></label>
        <VoiceDictationTextarea id="t-desc" className="textarea" value={description} onChange={e => setDescription(e.target.value)} />
      </div>
      </fieldset>
      <div className="row2">
        <fieldset className="field edit-fields" disabled={readOnly || busy}>
          <label>Assignees</label>
          {personal && !privateMeetingScope
            ? <p className="field__hint">Personal action items stay assigned to you.</p>
            : <>
                {privateMeetingScope && meetingAttendees === null && <p className="field__hint">Loading meeting attendees…</p>}
                {meetingAttendeesError && <p className="field__hint">{meetingAttendeesError}</p>}
                <AssigneePicker people={assigneePeople} selected={assigneeIds} selectedNames={initial?.assigneeNames || (initial?.ownerName ? [initial.ownerName] : [])} onChange={setAssigneeIds} disabled={busy || readOnly || (!!privateMeetingScope && meetingAttendees === null)} hint={privateMeetingScope ? 'Select everyone who owns this action item. Private meeting action items can be assigned only to people invited to this meeting. People already assigned stay visible.' : undefined} />
              </>}
        </fieldset>
        <div className="field">
          <label htmlFor="t-due">Due</label>
          <input id="t-due" className="input" type="date" value={dueDate || ''} disabled={busy || (readOnly && !dueDateOnly)} onChange={e => {
            const next = e.target.value
            setDueDate(next)
            if (!dueDateOnly && recurring && recurrence) setRecurrence({...recurrence, start: next || recurrence.start})
          }} />
          {!initial && <div className="field__hint">Seven days out by default.</div>}
        </div>
      </div>
      <fieldset className="edit-fields" disabled={readOnly || busy}>
      {!privateMeetingScope&&<div className="field">
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 520 }}>
          <input type="checkbox" checked={personal} onChange={e => setPersonal(e.target.checked)} />
          Personal — only you can see it, and it stays out of the Tactical meeting
        </label>
      </div>}
      {(!privateMeetingScope&&!personal&&!initial?.meetingId||privateMeetingScope&&itemTeamMapping)&&<AssignedTeamsField teams={companies} selected={assignedTeamIds} defaultTeamId={companyId} onChange={setAssignedTeamIds} disabled={busy || readOnly} allowEmpty={!!privateMeetingScope} description={privateMeetingScope?'Leave all teams unchecked to keep this action item private to the meeting. Members of selected teams can mark the item done and edit its due date.':'Selected teams see the same item. Their members can mark it done and edit its due date.'} />}
      <CadenceBuilder
        enabled={recurring}
        value={recurrence}
        defaultStart={dueDate || undefined}
        onEnabledChange={setRecurring}
        onChange={setRecurrence}
        onStartChange={setDueDate}
      />
      </fieldset>
    </Modal>
  )
}
