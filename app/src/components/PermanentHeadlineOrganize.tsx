import {useState, type DragEvent, type KeyboardEvent, type ReactNode} from 'react'
import type {Headline} from '../api'
import {
  UNCATEGORIZED_GROUP,
  groupPermanentHeadlines,
  knownPermanentGroups,
  movePermanentId,
  permanentGroupForTeam,
  shiftPermanentId,
} from '../../../platform/permanentHeadlineOrder'

export function PermanentSortOptions({authorLabel = 'Author', authorValue = 'author', authorDescValue = 'author-desc'}: {authorLabel?: string; authorValue?: string; authorDescValue?: string}) {
  return <>
    <option value="newest">Newest first</option>
    <option value="oldest">Oldest first</option>
    <option value={authorValue}>{authorLabel} A–Z</option>
    <option value={authorDescValue}>{authorLabel} Z–A</option>
    <option value="custom">Custom order</option>
  </>
}

export function usePermanentHeadlineOrganize({
  teamId, rows, displayed, canOrganize, onLayout,
}: {
  teamId: string
  rows: Headline[]
  displayed: Headline[]
  canOrganize: boolean
  onLayout: (orderedIds: string[], groups?: Record<string, string>) => Promise<void>
}) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const ids = displayed.map(row => row.id)

  const commit = async (orderedIds: string[], groups?: Record<string, string>) => {
    if (!canOrganize) return
    await onLayout(orderedIds, groups)
  }

  const move = (id: string, delta: number) => commit(shiftPermanentId(ids, id, delta))
  const dropOn = (targetId: string) => {
    const from = dragId
    setDragId(null)
    setOverId(null)
    if (!from || from === targetId) return
    return commit(movePermanentId(ids, from, targetId))
  }
  const dropOnGroup = (group: string) => {
    const from = dragId
    setDragId(null)
    setOverId(null)
    if (!from) return
    const next = ids.filter(id => id !== from)
    const sectionRows = displayed.filter(row => (permanentGroupForTeam(row, teamId) || UNCATEGORIZED_GROUP) === (group || UNCATEGORIZED_GROUP) && row.id !== from)
    const insertAt = sectionRows.length ? next.indexOf(sectionRows[sectionRows.length - 1].id) + 1 : next.length
    next.splice(insertAt < 0 ? next.length : insertAt, 0, from)
    return commit(next, {[from]: group === UNCATEGORIZED_GROUP ? '' : group})
  }

  return {dragId, overId, setDragId, setOverId, move, dropOn, dropOnGroup, ids, groups: knownPermanentGroups(rows, teamId)}
}

export function PermanentHeadlineOrganizer({
  headline, index, total, over, canOrganize, organize, children,
}: {
  headline: Headline
  index: number
  total: number
  over: boolean
  canOrganize: boolean
  organize: ReturnType<typeof usePermanentHeadlineOrganize>
  children: ReactNode
}) {
  const title = headline.body.split(/\r?\n/)[0].replace(/\s*\(PERMANENT AGENDA ITEM\)/ig, '')
  const editable = canOrganize && !headline.readOnly
  const onKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowUp') { event.preventDefault(); void organize.move(headline.id, -1) }
    if (event.key === 'ArrowDown') { event.preventDefault(); void organize.move(headline.id, 1) }
  }
  const dragProps = editable ? {
    draggable: true,
    onDragStart: (event: DragEvent<HTMLElement>) => { event.dataTransfer.effectAllowed = 'move'; organize.setDragId(headline.id) },
    onDragOver: (event: DragEvent<HTMLElement>) => { event.preventDefault(); organize.setOverId(headline.id) },
    onDragLeave: () => organize.setOverId(current => current === headline.id ? null : current),
    onDrop: (event: DragEvent<HTMLElement>) => { event.preventDefault(); void organize.dropOn(headline.id) },
    onDragEnd: () => { organize.setDragId(null); organize.setOverId(null) },
  } : {}

  return <div className={'permanent-headline-slot' + (over ? ' permanent-headline-slot--over' : '')} {...dragProps}>
    {editable && <div className="permanent-headline-organize" data-row-control="">
      <button type="button" className="rowitem__grip permanent-headline-grip" aria-label={`Reorder ${title}`} title="Drag to reorder. Arrow keys move this headline." onKeyDown={onKey}>⋮⋮</button>
      <button type="button" className="btn btn--sm permanent-headline-move" aria-label={`Move up: ${title}`} disabled={index === 0} onClick={() => void organize.move(headline.id, -1)}>Up</button>
      <button type="button" className="btn btn--sm permanent-headline-move" aria-label={`Move down: ${title}`} disabled={index === total - 1} onClick={() => void organize.move(headline.id, 1)}>Down</button>
    </div>}
    {children}
  </div>
}

export function PermanentHeadlineSections({
  teamId, rows, custom, collapsed, onToggle, organize, canOrganize, renderRow,
}: {
  teamId: string
  rows: Headline[]
  custom: boolean
  collapsed: Record<string, boolean>
  onToggle: (name: string) => void
  organize: ReturnType<typeof usePermanentHeadlineOrganize>
  canOrganize: boolean
  renderRow: (headline: Headline, index: number) => ReactNode
}) {
  const sections = custom ? groupPermanentHeadlines(rows, teamId) : [{name: '', rows}]
  let index = 0
  return <>{sections.map(section => {
    const body = section.rows.map(headline => {
      const current = index++
      return renderRow(headline, current)
    })
    if (!section.name) return <div key="flat" className="permanent-headline-section">{body}</div>
    const closed = !!collapsed[section.name]
    return <section key={section.name} className="permanent-headline-section" aria-label={section.name}
      onDragOver={canOrganize ? event => event.preventDefault() : undefined}
      onDrop={canOrganize ? event => { event.preventDefault(); void organize.dropOnGroup(section.name) } : undefined}>
      <button type="button" className="permanent-headline-section__toggle" aria-expanded={!closed} onClick={() => onToggle(section.name)}>
        <span aria-hidden="true">{closed ? '+' : '−'}</span> {section.name}
        <span className="muted"> {section.rows.length}</span>
      </button>
      {!closed && body}
    </section>
  })}</>
}
