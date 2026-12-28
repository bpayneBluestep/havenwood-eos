import { useEffect, useState } from 'react'
import { dropToIssue, createLinkedTodo, getMeetingOccurrence } from '../api'
import type { Issue, Origin, PersonRef } from '../api'
import { useApp } from '../state'
import { Modal, ErrorBanner, plusDaysIso } from '../lib/ui'
import AssigneePicker from './AssigneePicker'
import {storedTodoAssignees} from '../../../platform/todoAssignees'
import {VoiceDictationInput, VoiceDictationTextarea} from './VoiceDictation'

/*
 * "Drop to Issue" is the highest-traffic write in the product: it is reachable
 * from scorecard cells, rock rows, headlines and to-dos, and it is what makes an
 * L10 work at all. One component, used everywhere, so it behaves identically.
 */
export function DropToIssueModal({
  origin, suggestedTitle, scope, onClose, onDone,
}: {
  origin: Origin
  suggestedTitle: string
  scope?: {companyId: string; meetingId?: string; occurrenceDate?: string}
  onClose: () => void
  onDone?: () => void
}) {
  const { company } = useApp()
  const [title, setTitle] = useState(suggestedTitle)
  const [description, setDescription] = useState('')
  const [term, setTerm] = useState<'short' | 'long'>('short')
  const [priority, setPriority] = useState(3)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async () => {
    if (!title.trim()) { setErr('An issue needs a title.'); return }
    setBusy(true); setErr(null)
    try {
      await dropToIssue({ ...(scope ?? {companyId: company.id}), title: title.trim(), description, term, priority, origin })
      onDone?.()
      onClose()
    } catch (e: any) {
      setErr(e.message || 'Could not create the issue.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Drop to Issues"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn--primary" onClick={submit} disabled={busy}>
            {busy ? 'Adding…' : 'Add to Issues'}
          </button>
        </>
      }
    >
      <ErrorBanner error={err} onDismiss={() => setErr(null)} />
      {origin.kind !== 'manual' && (
        <div className="banner" style={{ marginBottom: 12 }}>
          <div>
            <div className="banner__b">From {origin.kind}</div>
            <span className="muted">{origin.label || origin.id}</span>
            <div className="field__hint">
              The issue remembers where it came from, so you can trace it back later.
            </div>
          </div>
        </div>
      )}
      <div className="field">
        <label htmlFor="dti-title">Issue</label>
        <VoiceDictationInput id="dti-title" className="input" value={title} autoFocus onChange={e => setTitle(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="dti-desc">Context <span className="faint">(optional)</span></label>
        <VoiceDictationTextarea id="dti-desc" className="textarea" value={description} onChange={e => setDescription(e.target.value)} />
      </div>
      <div className="row2">
        <div className="field">
          <label htmlFor="dti-term">List</label>
          <select id="dti-term" className="select" value={term} onChange={e => setTerm(e.target.value as any)}>
            <option value="short">{scope?.meetingId ? 'Short-term' : "Short-term (this quarter's Tactical meeting)"}</option>
            <option value="long">Long-term (the parking lot)</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="dti-pri">Priority</label>
          <select id="dti-pri" className="select" value={priority} onChange={e => setPriority(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}{n === 1 ? ' — highest' : n === 5 ? ' — lowest' : ''}</option>)}
          </select>
        </div>
      </div>
    </Modal>
  )
}

/*
 * The output of a solved issue is almost always a To-Do — this keeps the two
 * linked in both directions rather than leaving an orphan task.
 */
export function LinkedTodoModal({
  issueId, issueTitle, issue, companyId, people, onClose, onDone,
}: {
  issueId: string
  issueTitle: string
  issue?: Pick<Issue, 'meetingId' | 'occurrenceDate'>
  companyId?: string
  people?: PersonRef[]
  onClose: () => void
  onDone?: () => void
}) {
  const { team, teams, company } = useApp()
  const targetCompanyId = companyId || company.id
  const privateMeeting = !!(issue?.meetingId)
  const [meetingAttendees, setMeetingAttendees] = useState<PersonRef[] | null>(privateMeeting && people ? people : null)
  const [meetingAttendeesError, setMeetingAttendeesError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [assigneeIds, setAssigneeIds] = useState<string[]>([])
  const [dueDate, setDueDate] = useState(plusDaysIso(7))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const roster = privateMeeting
    ? (meetingAttendees || [])
    : (people || teams?.[targetCompanyId] || (targetCompanyId === company.id ? team : []))

  useEffect(() => {
    if (!issue?.meetingId) { setMeetingAttendees(null); setMeetingAttendeesError(null); return }
    if (people) { setMeetingAttendees(people); setMeetingAttendeesError(null); return }
    if (!issue.occurrenceDate) { setMeetingAttendees([]); setMeetingAttendeesError('This meeting date is missing, so the attendee list cannot be loaded.'); return }
    let cancelled = false
    setMeetingAttendees(null)
    setMeetingAttendeesError(null)
    getMeetingOccurrence(issue.meetingId, issue.occurrenceDate)
      .then(occurrence => { if (!cancelled) setMeetingAttendees(occurrence.attendees || []) })
      .catch(error => { if (!cancelled) { setMeetingAttendees([]); setMeetingAttendeesError(error instanceof Error ? error.message : 'Could not load the meeting attendees.') } })
    return () => { cancelled = true }
  }, [issue?.meetingId, issue?.occurrenceDate, people])

  const submit = async () => {
    if (!title.trim()) { setErr('A to-do needs a title.'); return }
    setBusy(true); setErr(null)
    try {
      const stored = storedTodoAssignees(assigneeIds, id => roster.find(person => person.id === id)?.name || '')
      await createLinkedTodo({ issueId, companyId: targetCompanyId, title: title.trim(), ownerId: stored.ownerId, ownerName: stored.ownerName, assigneeIds: stored.assigneeIds, dueDate })
      onDone?.()
      onClose()
    } catch (e: any) {
      setErr(e.message || 'Could not create the to-do.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Create a linked To-Do"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn--primary" onClick={submit} disabled={busy}>
            {busy ? 'Creating…' : 'Create To-Do'}
          </button>
        </>
      }
    >
      <ErrorBanner error={err} onDismiss={() => setErr(null)} />
      <div className="banner" style={{ marginBottom: 12 }}>
        <div><div className="banner__b">Solving</div><span className="muted">{issueTitle}</span></div>
      </div>
      <div className="field">
        <label htmlFor="lt-title">What needs doing?</label>
        <VoiceDictationInput id="lt-title" className="input" value={title} autoFocus onChange={e => setTitle(e.target.value)} />
      </div>
      <div className="row2">
        <div className="field">
          <label>Assignees</label>
          {privateMeeting && meetingAttendees === null && <p className="field__hint">Loading meeting attendees…</p>}
          {meetingAttendeesError && <p className="field__hint">{meetingAttendeesError}</p>}
          <AssigneePicker people={roster} selected={assigneeIds} onChange={setAssigneeIds} disabled={busy || (privateMeeting && meetingAttendees === null)} hint={privateMeeting ? 'Select everyone who owns this action item. A private meeting action item can be assigned only to people invited to this meeting.' : undefined} />
        </div>
        <div className="field">
          <label htmlFor="lt-due">Due</label>
          <input id="lt-due" className="input" type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
          <div className="field__hint">Seven days out by default. Longer than that should be a Rock.</div>
        </div>
      </div>
    </Modal>
  )
}
