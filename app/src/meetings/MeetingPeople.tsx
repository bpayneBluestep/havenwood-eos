import {useCallback, useEffect, useRef, useState} from 'react'
import type {MeetingOccurrence, MeetingPersonReview, MeetingPersonStatus, Occurrence} from '../api'
import {ApiError, archiveMeetingPersonReview, getMeetingPeopleReviewHistory, getMeetingPeopleReviews, saveMeetingPersonReview} from '../api'
import {VoiceDictationInput, VoiceDictationTextarea} from '../components/VoiceDictation'
import {reconcileRows} from '../lib/reconcileRows'
import {Empty, fmtDate, Modal, PersonName} from '../lib/ui'
import {useVisiblePolling} from '../lib/useVisiblePolling'
import {useApp} from '../state'

const statusLabels = {green: 'Green', yellow: 'Yellow', red: 'Red'} satisfies Record<MeetingPersonStatus, string>
const normalizedName = (name: string) => name.trim().toLowerCase()

interface PersonRow {
  id: string
  name: string
  ownerId: string
  ownerName: string
  cells: Map<string, MeetingPersonReview[]>
}

function reviewRows(reviews: MeetingPersonReview[]): PersonRow[] {
  const people = new Map<string, PersonRow>()
  const newestFirst = [...reviews].sort((a, b) => b.occurrenceDate.localeCompare(a.occurrenceDate))
  for (const review of newestFirst) {
    const id = JSON.stringify([review.ownerId, normalizedName(review.personName)])
    let person = people.get(id)
    if (!person) {
      person = {id, name: review.personName, ownerId: review.ownerId, ownerName: review.ownerName, cells: new Map()}
      people.set(id, person)
    }
    const existing = person.cells.get(review.occurrenceDate) ?? []
    person.cells.set(review.occurrenceDate, [...existing, review])
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name) || a.ownerName.localeCompare(b.ownerName))
}

interface Props {
  occurrence: MeetingOccurrence
  occurrences: Occurrence[]
  loadEarlierDates?: () => Promise<void>
  loadingEarlierDates: boolean
}

interface Editor {
  personName: string
  review?: MeetingPersonReview
}

export default function MeetingPeople({occurrence, occurrences, loadEarlierDates, loadingEarlierDates}: Props) {
  const {me} = useApp()
  const {date, meeting} = occurrence
  const [current, setCurrent] = useState(occurrence.peopleReviews ?? [])
  const [history, setHistory] = useState<MeetingPersonReview[]>([])
  const [historyState, setHistoryState] = useState<'loading' | 'ready' | 'error'>('ready')
  const [historyRetry, setHistoryRetry] = useState(0)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [details, setDetails] = useState<MeetingPersonReview | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const writeVersion = useRef(0)

  const earlierDates = occurrences
    .filter(past => past.date < date && !past.cancelled && past.attendees.some(person => person.id === me.id))
    .map(past => past.date).sort((left, right) => right.localeCompare(left))
  const dateList = earlierDates.join(',')

  useEffect(() => {
    let active = true
    if (!dateList) {
      setHistory([])
      setHistoryState('ready')
      return
    }
    setHistoryState('loading')
    getMeetingPeopleReviewHistory(meeting.id, date, dateList.split(',')).then(rows => {
      if (!active) return
      setHistory(rows)
      setHistoryState('ready')
    }).catch(() => {
      if (active) setHistoryState('error')
    })
    return () => { active = false }
  }, [meeting.id, date, dateList, historyRetry])

  const readCurrentReviews = useCallback(async () => {
    if (writing.current) return
    const version = writeVersion.current
    const incoming = await getMeetingPeopleReviews(meeting.id, date)
    if (!writing.current && version === writeVersion.current) setCurrent(previous => reconcileRows(previous, incoming))
  }, [meeting.id, date])
  useVisiblePolling(readCurrentReviews, 3000)

  const startEditing = (personName = '', review?: MeetingPersonReview) => {
    setError('')
    setEditor({personName, review})
  }

  const writeReview = async (write: () => Promise<void>, fallback: string) => {
    if (writing.current) return
    writing.current = true
    writeVersion.current++
    setBusy(true)
    setError('')
    try {
      await write()
      setEditor(null)
    } catch (reason) {
      if (reason instanceof ApiError && reason.current?.id === editor?.review?.id && editor?.review) {
        const refreshed = reason.current as MeetingPersonReview
        setCurrent(rows => rows.map(row => row.id === refreshed.id ? refreshed : row))
        setEditor({...editor, review: refreshed})
      }
      setError(reason instanceof Error ? reason.message : fallback)
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  const save = async (personName: string, status: MeetingPersonStatus, note: string) => {
    if (!editor) return
    const existing = editor.review
    if (current.some(row => row.ownerId === me.id && row.id !== existing?.id && normalizedName(row.personName) === normalizedName(personName))) {
      setError('You already added this person for this date. Select that cell to edit the status.')
      return
    }
    await writeReview(async () => {
      const result = await saveMeetingPersonReview({
        companyId: meeting.companyId, meetingId: meeting.id, occurrenceDate: date,
        id: existing?.id, rev: existing?.rev, personName: personName.trim(), status, note,
      })
      setCurrent(rows => [...rows.filter(row => row.id !== result.id), result])
    }, 'Could not save the People status.')
  }

  const remove = (review: MeetingPersonReview) =>
    writeReview(async () => {
      await archiveMeetingPersonReview({
        companyId: meeting.companyId, meetingId: meeting.id, occurrenceDate: date, id: review.id, rev: review.rev,
      })
      setCurrent(rows => rows.filter(row => row.id !== review.id))
    }, 'Could not remove the People status.')

  const dates = [date, ...earlierDates]
  const visibleDates = new Set(earlierDates)
  const people = reviewRows([...current, ...history.filter(review => visibleDates.has(review.occurrenceDate))])

  return <section className="card permanent-headlines meeting-people" aria-label="People">
    <div className="card__head headline-ribbon">
      <h2>People</h2>
      <button type="button" className="btn btn--sm" disabled={busy} onClick={() => startEditing()}>+ Person</button>
      {loadEarlierDates && <button type="button" className="btn btn--sm meeting-people__earlier" disabled={loadingEarlierDates || historyState === 'loading'}
        onClick={() => void loadEarlierDates()}>Earlier dates</button>}
    </div>
    <p className="meeting-people__prompt muted">Select a cell in the highlighted date to set a status or add a note.</p>
    {historyState === 'loading' && <p className="muted" role="status">Loading People history…</p>}
    {historyState === 'error' && <div className="meeting-people__history-error" role="alert">
      <span>Could not load People history.</span>
      <button type="button" className="btn btn--sm" onClick={() => setHistoryRetry(value => value + 1)}>Retry</button>
    </div>}
    {people.length === 0 ? <Empty title={historyState === 'loading' ? 'Loading People reviews…' : 'No people added'}/> :
      <div className="gridwrap" tabIndex={0} role="region" aria-label="People review dates">
        <table className="grid meeting-people__grid" aria-label="People status history">
          <thead><tr>
            <th className="c-meas" scope="col">Direct report</th>
            {dates.map(day => <th key={day} scope="col" className={day === date ? 'meeting-people__selected-date' : undefined}>
              <time dateTime={day}>{fmtDate(day)}</time>
              {day === date && <div className="week-date">Selected</div>}
            </th>)}
          </tr></thead>
          <tbody>{people.map(person => <tr key={person.id}>
            <th className="c-meas" scope="row">
              <div>{person.name}</div>
              <div className="meeting-people__byline">Added by <PersonName name={person.ownerName} id={person.ownerId} /></div>
            </th>
            {dates.map(day => {
              const reviews = person.cells.get(day)
              const editable = day === date && person.ownerId === me.id
              const cellLabel = `${person.name} on ${fmtDate(day)}`
              return <td key={day} className={'cell' + (day === date ? ' meeting-people__selected-date' : '')}>
                {reviews?.map(review => {
                  const status = statusLabels[review.status]
                  const tone = `meeting-people__value meeting-people__value--${review.status}`
                  if (editable || review.note) return <button key={review.id} type="button" className={tone}
                    disabled={editable && busy}
                    aria-label={editable ? `Edit status for ${cellLabel}, ${status}` : `Read note for ${cellLabel}, ${status}`}
                    onClick={() => editable ? startEditing(person.name, review) : setDetails(review)}>
                    {status}{review.note && <small>Note</small>}
                  </button>
                  return <span key={review.id} className={tone}>{status}</span>
                })}
                {!reviews && (editable ?
                  <button type="button" className="meeting-people__value meeting-people__empty-cell" disabled={busy}
                    aria-label={`Set status for ${cellLabel}`} onClick={() => startEditing(person.name)}>+</button> :
                  <span className="meeting-people__value muted" aria-label="No status">—</span>)}
              </td>
            })}
          </tr>)}</tbody>
        </table>
      </div>}
    {editor && <Modal title={editor.personName ? `People status for ${editor.personName}` : 'Add a direct report'} onClose={() => {if (!busy) setEditor(null)}}>
      <p className="muted">{fmtDate(date)}</p>
      <ReviewForm initialName={editor.personName} review={editor.review} busy={busy} error={error}
        onCancel={() => setEditor(null)} onSave={save} onRemove={remove}/>
    </Modal>}
    {details && <Modal title={`People note for ${details.personName}`} onClose={() => setDetails(null)}>
      <p className="muted">{fmtDate(details.occurrenceDate)} · {statusLabels[details.status]}</p>
      <p className="meeting-people__note">{details.note}</p>
    </Modal>}
  </section>
}

function ReviewForm({initialName, review, busy, error, onCancel, onSave, onRemove}: {
  initialName: string
  review?: MeetingPersonReview
  busy: boolean
  error: string
  onCancel: () => void
  onSave: (name: string, status: MeetingPersonStatus, note: string) => Promise<void>
  onRemove: (review: MeetingPersonReview) => Promise<void>
}) {
  const [name, setName] = useState(initialName)
  const [status, setStatus] = useState<MeetingPersonStatus | ''>(review?.status ?? '')
  const [note, setNote] = useState(review?.note ?? '')

  return <form className="meeting-people__form" onSubmit={event => {
    event.preventDefault()
    if (!busy && name.trim() && status) void onSave(name, status, note)
  }}>
    <div className="field">
      <label htmlFor="meeting-person-name">Direct report</label>
      <VoiceDictationInput id="meeting-person-name" className="input" maxLength={120} autoFocus={!initialName}
        required value={name} disabled={busy} onChange={event => setName(event.target.value)} />
    </div>
    <div className="field">
      <label htmlFor="meeting-person-status">Status</label>
      <select id="meeting-person-status" className={`select meeting-people__select meeting-people__select--${status}`}
        required autoFocus={!!initialName} value={status} disabled={busy} onChange={event => setStatus(event.target.value as MeetingPersonStatus | '')}>
        <option value="">Choose a status</option>
        {Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select>
    </div>
    <div className="field">
      <label htmlFor="meeting-person-note">Performance note <span className="faint">(optional)</span></label>
      <VoiceDictationTextarea id="meeting-person-note" className="textarea" rows={4} maxLength={1000}
        value={note} disabled={busy} onChange={event => setNote(event.target.value)}/>
      <div className="field__hint">{note.length}/1,000</div>
    </div>
    {error && <p className="overdue" role="alert">{error}</p>}
    <div className="meeting-people__form-actions">
      {review && <button type="button" className="btn meeting-people__remove" disabled={busy} onClick={() => void onRemove(review)}>Remove status</button>}
      <button type="button" className="btn" disabled={busy} onClick={onCancel}>Cancel</button>
      <button type="submit" className="btn btn--primary" disabled={busy || !name.trim() || !status}>{busy ? 'Saving…' : 'Save status'}</button>
    </div>
  </form>
}
