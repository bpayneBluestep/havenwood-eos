import {weekEndingLabel} from '../lib/periodLabels'
import {MEASURABLE_TAGS, type MeasurableTag, validateSourceUrl, assignedTeams, orderMeasurables, redPeriodLabel, greenPeriodLabel} from '../../../platform/scorecardModel'
import {newestPeriods} from '../lib/listModel'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getMeetingScorecard, getMeetings, getScorecard, peekScorecard, saveMeasurable, setScore, archiveMeasurable, saveScorecardSections } from '../api'
import type { Measurable, Scorecard as SC, Cell, Meeting } from '../api'
import { useApp } from '../state'
import {
  Avatar, Empty, ErrorBanner, Loading, Modal, OwnerPicker, RowMenu,
  cellClass, cellMark, fmtGoal, fmtValue, shortPeriod,
} from '../lib/ui'
import { DropToIssueModal } from '../components/DropToIssue'
import MeasurableTags from '../components/MeasurableTags'
import {useVisiblePolling} from '../lib/useVisiblePolling'
import {useLiveSectionActive,useLiveSectionPreload} from '../meetings/LiveSectionContext'
import {reconcileRowsSnapshot} from '../lib/reconcileRows'
import {VoiceDictationInput} from '../components/VoiceDictation'

/*
 * The scorecard is a GRID, not cards: rows are measurables, columns are the last
 * 13 periods, and the first column is sticky so the title, owner and goal stay
 * visible while you scroll the numbers. Every cell is directly editable, because
 * entering a week of numbers is the single most common thing anyone does here.
 *
 * The latest period is next to the measurable column. Cells follow the same
 * period sequence as the headings.
 */
export default function Scorecard({embedded=false,ownedOnly=false,companyId,initialData,meetingId,meetingDate}:{embedded?:boolean;ownedOnly?:boolean;companyId?:string;initialData?:SC;meetingId?:string;meetingDate?:string}) {
  const { company:activeCompany, companies,team:currentTeam,teams,me } = useApp()
  const targetCompanyId=companyId||activeCompany.id
  const company=companies.find(item=>item.id===targetCompanyId)||activeCompany
  const team=teams?.[targetCompanyId]||(targetCompanyId===activeCompany.id?currentTeam:[])
  const [cadence, setCadence] = useState('weekly')
  const [sc, setSc] = useState<SC | null>(()=>initialData||(!embedded && !meetingId && peekScorecard(targetCompanyId, 'weekly', 13))||null)
  const [err, setErr] = useState<string | null>(null)
  const [editing, setEditing] = useState<Measurable | 'new' | null>(null)
  const [sectionDraft, setSectionDraft] = useState<{scorecard:SC;focus?:string} | null>(null)
  const [loadingSections, setLoadingSections] = useState(false)
  const [dropFor, setDropFor] = useState<Measurable | null>(null)
  const sectionActive=useLiveSectionActive('scorecard')
  const preloadInactive=useLiveSectionPreload()
  const preloadAtMount=useRef(preloadInactive&&!sectionActive).current

  useEffect(()=>{if(embedded&&initialData)setSc(previous=>reconcileRowsSnapshot(previous,initialData))},[embedded,initialData])
  useEffect(() => {setSectionDraft(null)}, [targetCompanyId,cadence])

  const load = useCallback(() => {
    setErr(null)
    const request=meetingId&&meetingDate?getMeetingScorecard(meetingId,meetingDate,cadence,13):getScorecard(targetCompanyId, cadence, 13)
    request
      .then(result=>setSc(previous=>reconcileRowsSnapshot(previous,result)))
      .catch(e => setErr(e.message))
  }, [targetCompanyId, cadence, meetingId, meetingDate])

  useEffect(() => { if(!embedded){setSc(meetingId?null:(peekScorecard(targetCompanyId, cadence, 13)||null));load()}else if(preloadAtMount&&!initialData)load() }, [load,embedded,preloadAtMount,initialData,meetingId,targetCompanyId,cadence])
  useVisiblePolling(load,10000,embedded&&sectionActive,!initialData)

  const periods = newestPeriods(sc?.periods || [])
  const cadences = company.settings.scorecardCadences?.length ? company.settings.scorecardCadences : ['weekly']
  const visibleRows=useMemo(()=>(sc?.rows||[]).filter(row=>!ownedOnly||!!row.ownerId?.trim()),[sc,ownedOnly])
  const escalating = useMemo(() => visibleRows.filter(r=>r.escalate), [visibleRows])
  const canManageSections = !!sc?.sectionLayout?.canManage && sc.sectionLayout.teamId === targetCompanyId && sc.cadence === cadence
  const canCreate = sc?.canCreateMeasurable !== false
  const visibleSections = meetingId
    ? sc?.sectionLayout?.sections.filter(name => visibleRows.some(row => row.group === name))
    : sc?.sectionLayout?.sections
  const editorLayout = sectionDraft?.scorecard.sectionLayout

  async function openSections(focus?:string) {
    if (!sc || !canManageSections) return
    if (!meetingId) {setSectionDraft({scorecard:sc,focus});return}
    setLoadingSections(true); setErr(null)
    try {setSectionDraft({scorecard:await getScorecard(targetCompanyId,cadence,13),focus})}
    catch (error) {setErr(error instanceof Error ? error.message : 'Could not load scorecard sections.')}
    finally {setLoadingSections(false)}
  }

  return (
    <div className={embedded ? 'scorecard-workspace scorecard-workspace--embedded' : 'page scorecard-workspace'}>
      <div className="page__head">
        <div>
          {!embedded && <h1>Scorecard</h1>}
          <div className="page__sub">
            The 5–15 numbers that tell you whether the week worked. Click a value to edit it. Select a measurable title to change its number display.
          </div>
        </div>
        <div className="page__actions">
          {cadences.length > 1 && (
            <div className="seg" role="group" aria-label="Cadence">
              {cadences.map(c => (
                <button key={c} aria-pressed={cadence === c} onClick={() => setCadence(c)}>
                  {c[0].toUpperCase() + c.slice(1)}
                </button>
              ))}
            </div>
          )}
          {canManageSections && <button className="btn" disabled={loadingSections} onClick={() => void openSections()}>Manage sections</button>}
          {canCreate && <button className="btn btn--primary" onClick={() => setEditing('new')}>+ Measurable</button>}
        </div>
      </div>

      <ErrorBanner error={err} onDismiss={() => setErr(null)} />

      {/* The three-week rule is the most useful thing Ninety does, so it gets a
          banner rather than being buried in a row. */}
      {escalating.length > 0 && (
        <div className="banner banner--warn">
          <div>
            <div className="banner__b">
              {escalating.length === 1 ? 'One measurable has' : `${escalating.length} measurables have`} missed
              goal three periods running.
            </div>
            EOS says that belongs on the Issues list. Use the ⋯ menu on the row to drop it there.
          </div>
        </div>
      )}

      {!sc ? (
        <Loading what="Loading the scorecard" />
      ) : visibleRows.length === 0 && !visibleSections?.some(Boolean) ? (
        <div className="card">
          <Empty title={meetingId?'No scorecard items selected':'No measurables yet'}>
            {meetingId?'Select this one-on-one under Display in on a measurable.':'Add the 5–15 numbers your leadership team already reviews each week. Each one needs an owner and a goal — everything else is derived.'}
          </Empty>
        </div>
      ) : (
        <div className="card card__body--flush">
          <div className="gridwrap">
            <table className="grid">
              <thead>
                <tr>
                  <th className="c-meas">Measurable</th>
                  {periods.map(p => {
                    const endDate = weekEndingLabel(p, company.settings.weekEndsOn)
                    return <th key={p} scope="col" title={p}>
                      {shortPeriod(p)}{endDate&&<div className="week-date">{endDate}</div>}
                      {p === sc.currentPeriod && <div className="faint" style={{ fontSize: 9, fontWeight: 700 }}>NOW</div>}
                    </th>
                  })}
                  <th className="c-fill" aria-hidden="true" />
                </tr>
              </thead>
              <tbody>
                {withGroupHeaders(visibleRows,visibleSections).map(item =>
                  item.kind === 'group' ? (
                    <tr className="grid__group" key={'g-' + item.name}>
                      <td colSpan={sc.periods.length + 2}><span className="grid__group-label">{canManageSections ? <button type="button" className="section-title" disabled={loadingSections} title="Manage this section" onClick={()=>void openSections(item.name)}>{item.name || 'Ungrouped'}<span aria-hidden="true"> ✎</span></button> : item.name || 'Ungrouped'}</span></td>
                    </tr>
                  ) : (
                    <Row
                      key={item.row.id}
                      row={item.row}
                      current={sc.currentPeriod}
                      periods={periods}
                      onEdit={() => setEditing(item.row)}
                      onDrop={() => setDropFor(item.row)}
                      onArchive={async () => {
                        if (!confirm(`Archive "${item.row.title}"? Its history is kept.`)) return
                        try { await archiveMeasurable(item.row.id); load() } catch (e: any) { setErr(e.message) }
                      }}
                      onSaved={load}
                      onError={setErr}
                    />
                  ),
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {canManageSections && sectionDraft && editorLayout?.canManage && editorLayout.teamId === targetCompanyId &&
        sectionDraft.scorecard.cadence === cadence &&
        <SectionsModal layout={editorLayout} focusSection={sectionDraft.focus} rows={sectionDraft.scorecard.rows}
          companyId={targetCompanyId} cadence={cadence} onClose={() => setSectionDraft(null)}
          onSaved={() => {setSectionDraft(null); load()}}/>}

      {editing && (
        <MeasurableModal
          initial={editing === 'new' ? null : editing}
          companyId={targetCompanyId}
          team={team}
          defaultOwnerId={me.id}
          defaultOwnerName={me.name}
          cadence={cadence}
          preselectedMeetingId={meetingId}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load() }}
        />
      )}

      {dropFor && (
        <DropToIssueModal
          origin={{ kind: 'measurable', id: dropFor.id, label: dropFor.title }}
          suggestedTitle={`${dropFor.title} has missed goal 3 periods running`}
          onClose={() => setDropFor(null)}
        />
      )}
    </div>
  )
}

/** Measurables can be organised into labelled groups (Sales, Clinical, Ops…). */
type Item = {kind:'group'; name:string} | {kind:'row';row:Measurable}
function withGroupHeaders(rows: Measurable[], sections: string[] = []): Item[] {
  const groups = new Map<string,Measurable[]>(sections.map(name => [name, []]))
  for (const row of orderMeasurables(rows)) {
    const name = row.group || ''
    const group = groups.get(name)
    if (group) group.push(row)
    else groups.set(name,[row])
  }
  const headers = [...groups.keys()].some(Boolean)
  return [...groups].flatMap(([name, groupRows]):Item[] => [
    ...(headers ? [{kind:'group' as const,name}] : []),
    ...groupRows.map(row => ({kind:'row' as const,row})),
  ])
}

function Row({
  row, current, periods, onEdit, onDrop, onArchive, onSaved, onError,
}: {
  row: Measurable
  current: string
  periods: string[]
  onEdit: () => void
  onDrop: () => void
  onArchive: () => void
  onSaved: () => void
  onError: (m: string) => void
}) {
  return (
    <tr>
      <th className="c-meas" scope="row">
        <div className="meas__title">
          <Avatar name={row.ownerName} id={row.ownerId} sm/>
          <button type="button" className="meas__title-link" title={row.title} onClick={onEdit} disabled={row.readOnly}>{row.title}</button>
          {row.sourceUrl && <a className="meas__source" href={row.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Source material for ${row.title}`} title="Open source material">Source ↗</a>}
          {row.greenStreak !== undefined && row.greenStreak > 0 && (
            <span className="badge-streak badge-streak--green" title={`${row.greenStreak} consecutive scored periods on goal`}>
              <span aria-hidden="true">✓</span> {greenPeriodLabel(row.greenStreak, row.cadence)}
            </span>
          )}
          {row.escalate && (
            <span className="badge-escalate" title={row.redStreak === undefined ? 'Consecutive scored periods off goal' : `${row.redStreak} consecutive scored periods off goal`}>
              <span aria-hidden="true">▲</span> {row.redStreak === undefined ? 'Off goal' : redPeriodLabel(row.redStreak, row.cadence)}
            </span>
          )}

          <span className="meas__goal">{fmtGoal(row.goal, row.valueType)}</span>
          <span style={{ marginLeft: 'auto' }}>
            {row.readOnly ? <span className="pill pill--muted" title={`Definition managed by ${row.sourceTeamName || 'the source team'}`}>Shared</span> : <RowMenu>
              {close => (
                <>
                  <button onClick={() => { close(); onEdit() }}>Edit measurable</button>
                  <button onClick={() => { close(); onDrop() }}>Drop to Issues</button>
                  <hr />
                  <button onClick={() => { close(); onArchive() }}>Archive</button>
                </>
              )}
            </RowMenu>}
          </span>
        </div>
        <MeasurableTags tags={row.tags} />
      </th>

      {periods.map(period => row.cells.find(cell => cell.periodKey === period) || {periodKey: period, value: null, status: 'empty' as const, goal: row.goal, enteredBy: '', at: ''}).map(c => (
        <ScoreCell
          key={c.periodKey}
          measurableId={row.id}
          cell={c}
          valueType={row.valueType}
          isNow={c.periodKey === current}
          onSaved={onSaved}
          onError={onError}
        />
      ))}
      <td className="c-fill" aria-hidden="true" />
    </tr>
  )
}

/*
 * A single editable cell. Optimistic: the typed value shows immediately, the
 * write goes out on blur, and the row is refetched so the derived status and the
 * three-week flag come from the server rather than being guessed here.
 */
function ScoreCell({
  measurableId, cell, valueType, isNow, onSaved, onError,
}: {
  measurableId: string
  cell: Cell
  valueType: string
  isNow: boolean
  onSaved: () => void
  onError: (m: string) => void
}) {
  const [draft, setDraft] = useState<string>(cell.value === null ? '' : String(cell.value))
  const [busy, setBusy] = useState(false)
  const [focused,setFocused]=useState(false)

  // Keep in step when the server sends a new value (e.g. after another edit).
  useEffect(() => { setDraft(cell.value === null ? '' : String(cell.value)) }, [cell.value])

  const commit = async () => {
    const original = cell.value === null ? '' : String(cell.value)
    if (draft.trim() === original) return
    const parsed = draft.trim() === '' ? null : Number(draft)
    if (parsed !== null && !isFinite(parsed)) { setDraft(original); return }
    setBusy(true)
    try {
      await setScore(measurableId, cell.scorePeriodKey || cell.periodKey, parsed)
      onSaved()
    } catch (e: any) {
      setDraft(original)
      onError(e.message || 'Could not save that value.')
    } finally {
      setBusy(false)
    }
  }

  const mark = cellMark(cell.status)
  const label = `${cell.periodKey}: ${cell.value === null ? 'no value' : fmtValue(cell.value, valueType)}${
    cell.status === 'red' ? ', off goal' : cell.status === 'green' ? ', on goal' : ''
  }`

  return (
    <td className={cellClass(cell.status) + (isNow ? ' cell--now' : '')}>
      {mark && <span className="cell__mark" aria-hidden="true">{mark}</span>}
      {!focused && <span className="cell__display" aria-hidden="true">{draft.trim() === '' ? '' : fmtValue(Number(draft),valueType)}</span>}
      <input
        className={'cell__in' + (!focused ? ' cell__in--formatted' : '')}
        type="number"
        step="any"
        inputMode="decimal"
        value={draft}
        aria-label={label}
        title={label}
        onChange={e => setDraft(e.target.value)}
        onFocus={()=>setFocused(true)}
        onBlur={()=>{setFocused(false);void commit()}}
        onKeyDown={e => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') setDraft(cell.value === null ? '' : String(cell.value))
        }}
      />
      {busy && <span className="cell__saving" aria-hidden="true">•••</span>}
    </td>
  )
}

function MeasurableModal({
  initial, companyId, team, cadence, defaultOwnerId, defaultOwnerName, preselectedMeetingId, onClose, onSaved,
}: {
  initial: Measurable | null
  companyId: string
  team: any[]
  cadence: string
  defaultOwnerId: string
  defaultOwnerName: string
  preselectedMeetingId?:string
  onClose: () => void
  onSaved: () => void
}) {
  const {companies,scorecardEditing} = useApp()
  const sourceTeamId = initial?.sourceTeamId || companyId
  const [sourceUrl, setSourceUrl] = useState(initial?.sourceUrl || '')
  const [teamIds, setTeamIds] = useState(() => assignedTeams(sourceTeamId, initial?.assignedTeamIds))
  const [meetingIds,setMeetingIds]=useState(()=>initial?.assignedMeetingIds|| (preselectedMeetingId?[preselectedMeetingId]:[]))
  const [privateMeetings,setPrivateMeetings]=useState<{meeting:Meeting;teamId:string}[]>([])
  const [title, setTitle] = useState(initial?.title || '')
  const [tags, setTags] = useState<MeasurableTag[]>(initial?.tags ?? [])
  const [ownerId, setOwnerId] = useState(initial?.ownerId || defaultOwnerId || '')
  const [ownerName, setOwnerName] = useState(initial?.ownerName || defaultOwnerName || '')
  const [valueType, setValueType] = useState(initial?.valueType || 'number')
  const [op, setOp] = useState(initial?.goal?.op || 'gte')
  const [target, setTarget] = useState(initial?.goal?.target === null || initial?.goal?.target === undefined ? '' : String(initial.goal.target))
  const [target2, setTarget2] = useState(initial?.goal?.target2 === null || initial?.goal?.target2 === undefined ? '' : String(initial.goal.target2))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const meetingsByTeam = useMemo(() => {
    const grouped = new Map<string, Map<string, {title:string;date:string;meetings:Meeting[]}>>()
    const seen = new Set<string>()
    for (const {meeting, teamId} of privateMeetings) {
      if (seen.has(meeting.id)) continue
      seen.add(meeting.id)
      const date = meeting.recurrence?.start || meeting.nextDate || meeting.id
      const key = `${meeting.title}\u0000${date}`
      const choices = grouped.get(teamId) || new Map()
      const choice = choices.get(key) || {title:meeting.title,date,meetings:[]}
      choice.meetings.push(meeting)
      choices.set(key, choice)
      grouped.set(teamId, choices)
    }
    return new Map(Array.from(grouped, ([teamId, choices]) => [teamId, Array.from(choices.values()).sort((a, b) =>
      b.date.localeCompare(a.date) || a.title.localeCompare(b.title))]))
  }, [privateMeetings])

  useEffect(()=>{
    if(!scorecardEditing)return
    let active=true
    Promise.allSettled(companies.map(async option=>({option,result:await getMeetings(option.id)}))).then(results=>{
      if(!active)return
      setPrivateMeetings(results.flatMap(result=>result.status==='fulfilled'?result.value.result.rows.filter(meeting=>!meeting.archivedAt&&meeting.meetingTypeId==='one-on-one').map(meeting=>({meeting,teamId:result.value.option.id})):[]))
      if(results.some(result=>result.status==='rejected'))setErr('Some teams’ one-on-one meetings could not be loaded. Reload and try again.')
    }).catch(error=>{if(active)setErr(error.message||'Could not load one-on-one meetings.')})
    return()=>{active=false}
  },[companies,scorecardEditing])

  const submit = async () => {
    if (!title.trim()) { setErr('A measurable needs a title.'); return }
    if (op !== 'none' && target.trim() === '') { setErr('A goal with an operator needs a target.'); return }
    if (op === 'between' && target2.trim() === '') { setErr('A between goal needs a second target.'); return }
    setBusy(true); setErr(null)
    try {
      const validUrl = validateSourceUrl(sourceUrl)
      await saveMeasurable({
        companyId,
        id: initial?.id,
        rev: initial?.rev,
        title: title.trim(),
        tags,
        ...(scorecardEditing ? {sourceUrl: validUrl, assignedTeamIds: teamIds, assignedMeetingIds:meetingIds} : {}),
        ownerId, ownerName,
        cadence: initial?.cadence || cadence,
        valueType,
        goal: {
          op,
          target: op === 'none' ? null : Number(target),
          target2: op === 'between' ? Number(target2) : null,
        },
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
      title={initial ? 'Edit measurable' : 'New measurable'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn--primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </>
      }
    >
      <ErrorBanner error={err} onDismiss={() => setErr(null)} />
      <div className="field">
        <label htmlFor="m-title">Measurable</label>
        <VoiceDictationInput id="m-title" className="input" value={title} autoFocus onChange={e => setTitle(e.target.value)}
               placeholder="e.g. Census — end of week" />
      </div>
      <div className="field">
        <label>Owner</label>
        <OwnerPicker team={team} value={ownerId} valueName={ownerName} onChange={(id, n) => { setOwnerId(id); setOwnerName(n) }} />
        <div className="field__hint">Exactly one person is accountable for a number.</div>
      </div>
      <fieldset className="field team-assignments measurable-tag-options">
        <legend>Tags</legend>
        {MEASURABLE_TAGS.map(tag => (
          <label key={tag.id}>
            <input type="checkbox" checked={tags.includes(tag.id)} disabled={busy}
              onChange={event => {
                const checked = event.target.checked
                setTags(previous => checked ? [...previous, tag.id] : previous.filter(id => id !== tag.id))
              }} />
            {tag.label}
          </label>
        ))}
      </fieldset>
      {scorecardEditing && <><div className="field"><label htmlFor="m-source">Source material link <span className="faint">(optional)</span></label><VoiceDictationInput id="m-source" className="input" type="url" placeholder="https://…" value={sourceUrl} onChange={event => setSourceUrl(event.target.value)}/><div className="field__hint">Link to the report, document, or spreadsheet used for this number.</div></div>
      <fieldset className="field team-assignments">
        <legend>Display in</legend>
        <div className="field__hint">Choose teams and specific one-on-one meetings. They use the same score history. Only invited people can open a private meeting. Selecting a meeting also selects its team. The source team manages the definition.</div>
        {companies.map(option => {
          const meetings = meetingsByTeam.get(option.id) || []
          const selectedCount = meetings.filter(choice => choice.meetings.every(meeting => meetingIds.includes(meeting.id))).length
          const partialCount = meetings.filter(choice => choice.meetings.some(meeting => meetingIds.includes(meeting.id)) && !choice.meetings.every(meeting => meetingIds.includes(meeting.id))).length
          return <div className="team-assignments__team" key={option.id}>
            <label><input type="checkbox" checked={teamIds.includes(option.id)} disabled={option.id === sourceTeamId || busy || selectedCount + partialCount > 0} onChange={event => setTeamIds(ids => event.target.checked ? [...ids,option.id] : ids.filter(id => id !== option.id))}/>{option.name}{option.id === sourceTeamId ? ' (source team)' : ''}</label>
            {meetings.length > 0 && <details className="team-assignments__meetings">
              <summary>One-on-one meetings ({selectedCount} of {meetings.length} selected{partialCount ? `, ${partialCount} partial` : ''})</summary>
              {meetings.map(choice => <label key={`${choice.title}:${choice.date}`}>
                <input type="checkbox" checked={choice.meetings.every(meeting => meetingIds.includes(meeting.id))} aria-checked={choice.meetings.some(meeting => meetingIds.includes(meeting.id)) && !choice.meetings.every(meeting => meetingIds.includes(meeting.id)) ? 'mixed' : undefined} disabled={busy} onChange={event => {
                  const idsForChoice = choice.meetings.map(meeting => meeting.id)
                  setMeetingIds(ids => event.target.checked ? Array.from(new Set([...ids,...idsForChoice])) : ids.filter(id => !idsForChoice.includes(id)))
                  if (event.target.checked) setTeamIds(ids => ids.includes(option.id) ? ids : [...ids,option.id])
                }}/>
                {choice.title} · {choice.date}{choice.meetings.length > 1 ? ` (${choice.meetings.length} meetings)` : ''}
              </label>)}
            </details>}
          </div>
        })}
        {teamIds.filter(id => !companies.some(option => option.id === id)).map(id => <label key={id}><input type="checkbox" checked disabled/>Existing team (not currently accessible)</label>)}
        {meetingIds.filter(id => !privateMeetings.some(row => row.meeting.id === id)).map(id => <label key={id}><input type="checkbox" checked disabled/>Existing one-on-one meeting (not currently accessible)</label>)}
      </fieldset></>}
      <div className="row3">
        <div className="field">
          <label htmlFor="m-vt">Value</label>
          <select id="m-vt" className="select" value={valueType} onChange={e => setValueType(e.target.value)}>
            <option value="number">Number</option>
            <option value="currency">Dollars</option>
            <option value="percent">Percentage</option>
            <option value="time">Time</option>
            <option value="yesno">Yes / No</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="m-op">Goal</label>
          <select id="m-op" className="select" value={op} onChange={e => setOp(e.target.value)}>
            <option value="gte">at least (≥)</option>
            <option value="gt">more than (&gt;)</option>
            <option value="lte">at most (≤)</option>
            <option value="lt">less than (&lt;)</option>
            <option value="eq">exactly (=)</option>
            <option value="between">between</option>
            <option value="none">no goal</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="m-t">{op === 'between' ? 'From' : 'Target'}</label>
          <input id="m-t" className="input" type="number" step="any" value={target}
                 disabled={op === 'none'} onChange={e => setTarget(e.target.value)} />
        </div>
      </div>
      {op === 'between' && (
        <div className="field">
          <label htmlFor="m-t2">To</label>
          <input id="m-t2" className="input" type="number" step="any" value={target2} onChange={e => setTarget2(e.target.value)} />
        </div>
      )}
      <div className="field__hint">Display example: {fmtValue(valueType === 'percent' ? 0.30 : 1234.56,valueType)}. Formatting does not change stored values. Enter 0.30 for 0.30%.</div>
      <div className="field__hint">
        Red and green are worked out from the goal every time the scorecard is read — change a
        target and the history recolours to match, which is what you want.
      </div>
    </Modal>
  )
}

export function SectionsModal({layout, rows, companyId, cadence, onClose, onSaved, focusSection}: {
  layout:NonNullable<SC['sectionLayout']>
  rows:Measurable[]
  companyId:string
  cadence:string
  onClose:() => void
  onSaved:() => void
  focusSection?:string
}) {
  const [sections, setSections] = useState(() =>
    layout.sections.map((name, id) => ({id, name, originalName:name as string | undefined})),
  )
  const nextId = useRef(sections.length)
  const [focusId, setFocusId] = useState(() => sections.find(section => section.originalName === focusSection)?.id)
  const [placements, setPlacements] = useState(() => {
    const idsByName = new Map(sections.map(section => [section.name, section.id]))
    return new Map(rows.map(row => [row.id, idsByName.get(row.group || '')]))
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function addSection() {
    const id = nextId.current++
    setSections(current => [...current, {id, name:'', originalName:undefined}])
    setFocusId(id)
  }

  function move(index: number, direction: number) {
    setSections(current => {
      const next = [...current]
      const destination = index + direction
      const section = next[index]
      next[index] = next[destination]
      next[destination] = section
      return next
    })
  }

  async function save() {
    if (sections.some(section => section.originalName !== '' && !section.name.trim())) {
      setError('Enter a name for each section.')
      return
    }
    const names = new Map(sections.map(section => [section.id, section.name.trim()]))
    const assignments = rows.map(row => ({id:row.id, group:names.get(placements.get(row.id) ?? -1)}))
    if (assignments.some(row => row.group === undefined)) {
      setError('Choose a section for every measurable.')
      return
    }
    setBusy(true); setError(null)
    try {
      await saveScorecardSections({
        companyId, cadence, layoutRev:layout.rev, sections:[...names.values()],
        placements:assignments.map(row => ({id:row.id,group:row.group!})),
        revisions:rows.map(row => ({id:row.id,rev:row.rev})),
      })
      onSaved()
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : 'Could not save sections.')
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Manage scorecard sections" onClose={onClose} footer={<>
    <button className="btn" disabled={busy} onClick={onClose}>Cancel</button>
    <button className="btn btn--primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save sections'}</button>
  </>}>
    <ErrorBanner error={error}/>
    <div className="section-editor">
      {sections.map((section,index) => {
        const label = section.name.trim() || (section.originalName === undefined ? 'New section' : 'Ungrouped')
        return <div className="section-editor__row" key={section.id}>
          <label>Section name
            <VoiceDictationInput autoFocus={section.id === focusId} className="input"
              aria-label={`Section name for ${section.originalName === undefined ? 'new section' : section.originalName || 'Ungrouped'}`}
              value={section.name} disabled={busy}
              onChange={event => setSections(current => current.map(value =>
                value.id === section.id ? {...value,name:event.target.value} : value,
              ))}
            />
          </label>
          <button className="btn btn--sm" aria-label={`Move ${label} up`} disabled={busy || index === 0} onClick={() => move(index,-1)}>↑</button>
          <button className="btn btn--sm" aria-label={`Move ${label} down`} disabled={busy || index === sections.length - 1} onClick={() => move(index,1)}>↓</button>
        </div>
      })}
      <div><button type="button" className="btn btn--sm" disabled={busy} onClick={addSection}>+ Section</button></div>
    </div>
    {rows.length > 0 && <fieldset className="section-placements">
      <legend>Move measurables</legend>
      {rows.map(row => <label className="section-placements__row" key={row.id}>
        <span>{row.title}</span>
        <select className="select" aria-label={`Section for ${row.title}`} disabled={busy}
          value={placements.get(row.id) ?? ''}
          onChange={event => setPlacements(current => new Map(current).set(row.id,Number(event.target.value)))}>
          {sections.map(section => <option key={section.id} value={section.id}>
            {section.name.trim() || (section.originalName === undefined ? 'New section' : 'Ungrouped')}
          </option>)}
        </select>
      </label>)}
    </fieldset>}
  </Modal>
}
