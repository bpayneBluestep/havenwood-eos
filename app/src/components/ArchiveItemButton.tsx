import {archiveWorkItem} from '../api'
import {useApp} from '../state'
import type {ManualArchiveType} from '../../../platform/teamArchive'

const itemLabels = {headline:'headline', todo:'action item', issue:'issue'}

export default function ArchiveItemButton({companyId, type, item, busy, setBusy, setError, onArchived}: {
  companyId: string
  type: ManualArchiveType
  item?: {id: string; rev: number; title?: string; body?: string; archivedAt?: string | null; readOnly?: boolean} | null
  busy: boolean
  setBusy: (busy: boolean) => void
  setError: (message: string | null) => void
  onArchived: () => void
}) {
  const {manualItemArchive} = useApp()
  if (!manualItemArchive || !item || item.readOnly || item.archivedAt) return null
  const {id, rev, title, body} = item
  const label = itemLabels[type]
  async function archive() {
    const name = title || body
    if (!window.confirm(`Archive ${name ? `“${name}”` : `this ${label}`}? The saved item leaves all lists where it appears. You can restore it from the Archive.`)) return
    setBusy(true)
    setError(null)
    try {
      await archiveWorkItem(companyId, type, id, rev)
      onArchived()
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not archive this ${label}.`)
    } finally { setBusy(false) }
  }
  return <button type="button" className="btn btn--danger archive-item-button" disabled={busy} onClick={archive}>
    Archive
  </button>
}
