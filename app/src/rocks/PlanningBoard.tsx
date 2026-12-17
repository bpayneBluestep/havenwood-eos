import { useMemo, useRef, useState } from 'react'
import type { Rock } from '../api'
import { Avatar, ErrorBanner, Modal, RowMenu, StatusPill } from '../lib/ui'
import { rowEditor } from '../lib/rowEditor'
import { nextRockQuarter } from './model'
import './planningBoard.css'

type Props = {
  rows: Rock[]
  currentQuarter: string
  onEdit: (rock: Rock) => void
  onArchive: (rock: Rock) => void
  onMove: (rock: Rock, quarter: string) => Promise<void>
}

const quarterOf = (rock: Rock) => rock.displayQuarterKey || rock.quarterKey || ''
const validQuarter = (value: string) => /^[1-9]\d{3}-Q[1-4]$/.test(value)
const movable = (rock: Rock) => !!rock.companyId && !rock.readOnly && !rock.archivedAt

export default function PlanningBoard({ rows, currentQuarter, onEdit, onArchive, onMove }: Props) {
  const columns = useMemo(() => boardColumns(rows, currentQuarter), [rows, currentQuarter])
  const drag = useRef<Rock | null>(null)
  const saving = useRef(false)
  const [dragged, setDragged] = useState<Rock | null>(null)
  const [target, setTarget] = useState<string | null>(null)
  const [moveFor, setMoveFor] = useState<Rock | null>(null)
  const [destination, setDestination] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const canDrop = (rock: Rock | null, quarter: string) =>
    !!rock && movable(rock) && !saving.current && validQuarter(quarter) && quarter !== quarterOf(rock)

  function endDrag() {
    drag.current = null
    setDragged(null)
    setTarget(null)
  }

  async function move(rock: Rock, quarter: string) {
    if (!canDrop(rock, quarter)) return
    saving.current = true
    setPending(true)
    setError('')
    setNotice('')
    try {
      await onMove(rock, quarter)
      setMoveFor(null)
      setNotice(`${rock.title} moved to ${quarter}.`)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not move the Rock.')
    } finally {
      saving.current = false
      setPending(false)
    }
  }

  const closeMove = () => {
    if (saving.current) return
    setError('')
    setMoveFor(null)
  }

  return (
    <>
      {!moveFor && error && <div role="alert"><ErrorBanner error={error} onDismiss={() => setError('')} /></div>}
      <div className="planning-board__status" role="status">
        {pending ? 'Moving Rock…' : notice}
      </div>
      <div className="planning-board">
        {columns.map(column => (
          <section
            className={'card planning-board__column' + (target === column.quarterKey ? ' planning-board__column--active' : '')}
            aria-label={column.quarterKey || 'No quarter'}
            key={column.quarterKey}
            onDragOver={event => {
              if (canDrop(drag.current, column.quarterKey)) {
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                setTarget(column.quarterKey)
              } else {
                setTarget(null)
              }
            }}
            onDragLeave={event => {
              if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                setTarget(previous => previous === column.quarterKey ? null : previous)
              }
            }}
            onDrop={event => {
              const rock = drag.current
              if (!rock) return
              event.preventDefault()
              endDrag()
              void move(rock, column.quarterKey)
            }}
          >
            <div className="card__head">
              <h3>{column.quarterKey || 'No quarter'}</h3>
              {column.quarterKey === currentQuarter && <span className="pill pill--muted">current</span>}
              <span className="card__end mono faint">{column.rows.length}</span>
            </div>
            <div className="card__body planning-board__cards">
              {column.rows.length === 0 && <span className="faint">Empty</span>}
              {column.rows.map(rock => (
                <div
                  key={rock.id}
                  className={'planning-board__rock' + (dragged?.id === rock.id ? ' planning-board__rock--dragged' : '')}
                  {...rowEditor(() => onEdit(rock), !!rock.readOnly || pending)}
                  draggable={movable(rock) && !pending}
                  onDragStart={event => {
                    if (!movable(rock) || saving.current) {
                      event.preventDefault()
                      return
                    }
                    event.dataTransfer.setData('text/plain', rock.id)
                    event.dataTransfer.effectAllowed = 'move'
                    drag.current = rock
                    setDragged(rock)
                  }}
                  onDragEnd={endDrag}
                >
                  <div className="planning-board__title">{rock.title}</div>
                  <div className="planning-board__details">
                    <Avatar name={rock.ownerName} id={rock.ownerId} sm />
                    <StatusPill status={rock.status} />
                    {rock.dueDate && <span className="mono faint">{rock.dueDate}</span>}
                    {rock.foreign && rock.companyName && <span className="pill pill--muted">{rock.companyName}</span>}
                    {rock.companyRock && <span className="pill pill--muted">company</span>}
                    {!rock.readOnly && (movable(rock) || rock.canArchive) && (
                      <RowMenu label={`Actions for ${rock.title}`}>
                        {close => (
                          <>
                            {movable(rock) && <button disabled={pending} onClick={() => {
                              close()
                              setError('')
                              setDestination('')
                              setMoveFor(rock)
                            }}>Move to quarter</button>}
                            {rock.canArchive && <button disabled={pending} onClick={() => {
                              close()
                              onArchive(rock)
                            }}>Archive Rock</button>}
                          </>
                        )}
                      </RowMenu>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      {moveFor && (
        <Modal title={`Move ${moveFor.title}`} onClose={closeMove} footer={
          <>
            <button className="btn" disabled={pending} onClick={closeMove}>Cancel</button>
            <button className="btn btn--primary" disabled={pending || !destination}
              onClick={() => void move(moveFor, destination)}>Move Rock</button>
          </>
        }>
          {error && <div role="alert"><ErrorBanner error={error} onDismiss={() => setError('')} /></div>}
          <label className="field">
            Destination quarter
            <select className="select" value={destination} disabled={pending}
              onChange={event => setDestination(event.target.value)}>
              <option value="">Choose a quarter</option>
              {columns.filter(column => validQuarter(column.quarterKey) && column.quarterKey !== quarterOf(moveFor))
                .map(column => <option key={column.quarterKey}>{column.quarterKey}</option>)}
            </select>
          </label>
        </Modal>
      )}
    </>
  )
}

function boardColumns(rows: Rock[], currentQuarter: string) {
  const byQuarter = new Map<string, Rock[]>()
  let quarter = currentQuarter
  for (let i = 0; i < 4; i++) {
    if (quarter) byQuarter.set(quarter, [])
    quarter = nextRockQuarter(quarter)
  }
  for (const rock of rows) {
    const key = quarterOf(rock)
    const column = byQuarter.get(key)
    if (column) column.push(rock)
    else byQuarter.set(key, [rock])
  }
  return [...byQuarter.entries()]
    .sort(([left], [right]) => left && right ? left.localeCompare(right) : left ? -1 : right ? 1 : 0)
    .map(([quarterKey, rows]) => ({quarterKey, rows}))
}
