import { useState } from 'react'
import { saveMilestone, type Rock, type Milestone, type Person } from '../api'
import { ErrorBanner, Modal } from '../lib/ui'
import { VoiceDictationInput } from '../components/VoiceDictation'
import { MilestoneOwnerSelect } from './MilestoneOwner'

export default function MilestoneEditor({ rock, item, people, onClose, onSaved }: {
  rock: Rock
  item: Milestone
  people: Person[]
  onClose: () => void
  onSaved: () => void
}) {
  const [title, setTitle] = useState(item.title)
  const [ownerId, setOwnerId] = useState(item.ownerId || '')
  const [dueDate, setDueDate] = useState(item.dueDate || '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    if (busy || !title.trim()) return
    setBusy(true)
    setError('')
    try {
      await saveMilestone(rock.id, { id: item.id, title: title.trim(), ownerId, dueDate }, rock.rev)
      onSaved()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save the milestone.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Edit milestone" onClose={() => { if (!busy) onClose() }} footer={
      <>
        <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn btn--primary" onClick={() => void save()} disabled={busy || !title.trim()}>Save milestone</button>
      </>
    }>
      <ErrorBanner error={error} />
      <label className="field">
        Milestone
        <VoiceDictationInput autoFocus className="input" value={title} onChange={event => setTitle(event.target.value)} disabled={busy} />
      </label>
      <label className="field">
        Owner
        <MilestoneOwnerSelect rock={rock} people={people} value={ownerId} valueName={item.ownerName} disabled={busy} onChange={setOwnerId} />
      </label>
      <label className="field">
        Due date
        <input className="input" type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} disabled={busy} />
      </label>
    </Modal>
  )
}
