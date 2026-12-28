import ArchiveItemButton from '../components/ArchiveItemButton'
import {rowEditor} from '../lib/rowEditor'
import {validateSourceUrl} from '../../../platform/scorecardModel'
import QuickCreateButtons from '../components/QuickCreateButtons'
import IssueTeamPicker from '../components/IssueTeamPicker'
import {compareNames, compareDates, priorityLabel, priorityLabels} from '../lib/listModel'
import FollowupContext from '../meetings/FollowupContext'
import IssueDiscussionTimer, {IssueTimerContext} from '../meetings/IssueDiscussionTimer'
import { memo, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { getIssues, peekIssues, getMeetingOccurrence, saveIssue, rankIssues, solveIssue, archiveIssues } from '../api'
import type { Issue } from '../api'
import { useApp } from '../state'
import {
  Avatar, PersonName, Empty, ErrorBanner, Loading, Modal, OwnerPicker, RowMenu,
  fmtDate, firstLast,
} from '../lib/ui'
import { LinkedTodoModal } from '../components/DropToIssue'
import CadenceBuilder, {recurrencePayload} from '../components/CadenceBuilder'
import type {ItemRecurrence} from '../../../platform/itemRecurrence'
import {recurrenceLabel} from '../../../platform/itemRecurrence'
import {useVisiblePolling} from '../lib/useVisiblePolling'
import {useLiveSectionActive,useLiveSectionPreload} from '../meetings/LiveSectionContext'
import {reconcileRows} from '../lib/reconcileRows'
import {VoiceDictationInput, VoiceDictationTextarea} from '../components/VoiceDictation'

/*
 * A ranked list you can drag. Short-term is what the weekly L10 works through;
 * long-term is the parking lot that feeds future Rocks.
 *
 * IDS — Identify, Discuss, Solve — is a discipline, not a data structure. What
 * the software owes it is: an order, and a solve action whose output is a To-Do.
 */
function Issues({embedded=false,headingLabel='Issues',companyId,initialRows,meetingScope,meetingTeam,onChange}:{embedded?:boolean;headingLabel?:string;companyId?:string;initialRows?:Issue[];meetingScope?:{meetingId:string;occurrenceDate:string};meetingTeam?:any[];onChange?:()=>void}) {
  const {company,team,teams,me,nameOf,companies,meetingWorkflow}=useApp()
  const targetCompanyId=companyId||company.id
  const targetTeam=meetingTeam||teams?.[targetCompanyId]||(targetCompanyId===company.id?team:[])
  const [sectionFilters,setSectionFilters]=useState<Record<string,{owner:string;team:string;sort:string}>>({permanent:{owner:'',team:'',sort:'importance'},new:{owner:'',team:'',sort:'importance'}})
  const [newPermanent,setNewPermanent]=useState(false)
  const [inlineId, setInlineId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const ownerName = (issue: Issue) => firstLast({name: issue.ownerName || nameOf(issue.ownerId)})
  const [term, setTerm] = useState<'short' | 'long'>('short')
  const [showSolved, setShowSolved] = useState(false)
  const [rows, setRows] = useState<Issue[] | null>(()=>initialRows||(!embedded && peekIssues(targetCompanyId, 'short', 'open')?.rows)||null)
  const [err, setErr] = useState<string | null>(null)
  const [editing, setEditing] = useState<Issue | 'new' | null>(null)
  const [solving, setSolving] = useState<Issue | null>(null)
  const [linkFor, setLinkFor] = useState<Issue | null>(null)
  const dragId = useRef<string | null>(null)
  const requestVersion=useRef(0)
  const [overId, setOverId] = useState<string | null>(null)
  const sectionActive=useLiveSectionActive('ids')
  const preloadInactive=useLiveSectionPreload()
  const preloadAtMount=useRef(preloadInactive&&!sectionActive).current

  useEffect(()=>{if(embedded&&initialRows)setRows(previous=>reconcileRows(previous,initialRows))},[embedded,initialRows])

  const load = useCallback(async () => {
    const version=++requestVersion.current
    setErr(null)
    try {
      const result=meetingScope
        ? {rows:(await getMeetingOccurrence(meetingScope.meetingId,meetingScope.occurrenceDate)).issues}
        : await getIssues(targetCompanyId, term, showSolved ? undefined : 'open')
      if(version===requestVersion.current)setRows(previous=>reconcileRows(previous,result.rows))
    }
    catch(e){if(version===requestVersion.current)setErr(e instanceof Error?e.message:String(e))}
  }, [targetCompanyId, term, showSolved, meetingScope?.meetingId, meetingScope?.occurrenceDate])
  const refresh = useCallback(() => {void load();if(meetingScope)onChange?.()},[load,meetingScope,onChange])

  useEffect(() => { if(!embedded){setRows(meetingScope?null:(peekIssues(targetCompanyId, term, showSolved ? undefined : 'open')?.rows||null));void load()}else if(preloadAtMount&&!initialRows){void load()} return()=>{++requestVersion.current} }, [load,embedded,preloadAtMount,initialRows,meetingScope,targetCompanyId,term,showSolved])
  useVisiblePolling(load,10000,embedded&&sectionActive&&!inlineId&&!editing&&!solving&&!linkFor,!!meetingScope||!initialRows)

  const onDrop = async (targetId: string, sort:string, sectionRows:Issue[]) => {
    const from = dragId.current
    dragId.current = null
    setOverId(null)
    if (sort !== 'manual' || !from || !rows || from === targetId || rows.find(r=>r.id===targetId)?.readOnly) return
    const ids = sectionRows.filter(r=>!r.readOnly).map(r => r.id)
    const fi = ids.indexOf(from), ti = ids.indexOf(targetId)
    if (fi < 0 || ti < 0) return
    ids.splice(ti, 0, ids.splice(fi, 1)[0])
    // Optimistic: reorder locally, then let the server confirm.
    let index = 0
    setRows(rows.map(row => ids.includes(row.id) ? rows.find(item => item.id === ids[index++])! : row))
    try { await rankIssues(ids); refresh() } catch (e: any) { setErr(e.message); refresh() }
  }


  const issueRows=(rows||[]).filter(issue=>!meetingScope||issue.term===term)
  const displayedRows=issueRows.filter(issue=>showSolved||issue.status==='open')
  const solvedCount = meetingScope ? issueRows.filter(r => r.status === 'solved').length : rows ? rows.filter(r => r.status === 'solved').length : 0

  return (
    <div className={embedded ? 'meeting-issues' : 'page'}>
      <div className="page__head">
        <div>
          <div className="issues-heading">
            {embedded ? <h2>{headingLabel}</h2> : <h1>Issues</h1>}
            <p className="ids-guide">
              <span>Issue: Identify the root issue</span><br/>
              <span>Discuss: Discuss who should be responsible and what should be done</span><br/>
              <span>Solve: Assign an action item with a clear objective and deadline</span>
            </p>
          </div>
        </div>
        <div className="page__actions">          <div className="seg" role="group" aria-label="Term">
            <button aria-pressed={term === 'short'} onClick={() => setTerm('short')}>Short-term</button>
            <button aria-pressed={term === 'long'} onClick={() => setTerm('long')}>Long-term</button>
          </div>
          <button className="btn" aria-pressed={showSolved} onClick={() => setShowSolved(s => !s)}>
            {showSolved ? 'Hide solved' : 'Show solved'}
          </button>
          {showSolved && solvedCount > 0 && (
            <button
              className="btn"
              onClick={async () => {
                const ids = rows!.filter(r => !r.readOnly&&r.status === 'solved').map(r => r.id)
                if (!confirm(`Archive ${ids.length} solved issue${ids.length > 1 ? 's' : ''}? The record is kept.`)) return
                try { await archiveIssues(ids); refresh() } catch (e: any) { setErr(e.message) }
              }}
            >
              Archive solved ({solvedCount})
            </button>
          )}
          {!meetingScope&&<QuickCreateButtons companyId={targetCompanyId} onSaved={load}/>}
        </div>
      </div>

      <ErrorBanner error={err} onDismiss={() => setErr(null)} />

      {(['permanent','new'] as const).map(section=>{
        const permanent=section==='permanent'
        const label=permanent?'Permanent issues':'New issues'
        const sectionRows=displayedRows.filter(issue=>!!issue.permanent===permanent)
        const {owner:ownerFilter,team:assignedTeam,sort}=sectionFilters[section]
        const change=(patch:Partial<typeof sectionFilters[string]>)=>setSectionFilters(current=>({...current,[section]:{...current[section],...patch}}))
        const setOwnerFilter=(owner:string)=>change({owner})
        const setAssignedTeam=(team:string)=>change({team})
        const setSort=(update:(current:string)=>string)=>change({sort:update(sort)})
        const visible = sectionRows.filter(issue => (!ownerFilter || (ownerFilter === 'unassigned' ? !issue.ownerId : issue.ownerId === ownerFilter)) && (!assignedTeam || (assignedTeam === 'unassigned' ? !issue.responsibleTeamId : issue.responsibleTeamId === assignedTeam))).sort((a, b) => {
    if (sort === 'owner') return compareNames(ownerName(a), ownerName(b))
    if (sort === 'importance' || sort === 'importance-asc') {
      if (a.priority === null || b.priority === null) return a.priority === b.priority ? 0 : a.priority === null ? 1 : -1
      return sort === 'importance' ? b.priority - a.priority : a.priority - b.priority
    }
    if (sort === 'owner-desc') return compareNames(ownerName(b), ownerName(a))
    if (sort === 'newest' || sort === 'oldest') return compareDates(a.createdDate, b.createdDate, sort === 'newest')
    return 0
  })

        return <section className="issue-section" aria-label={label} key={section}>
          <div className="card__head headline-ribbon">
            <h2>{label}</h2>
            <button className="btn btn--sm" aria-label={permanent?'Add permanent issue':'Add new issue'} onClick={()=>{setNewPermanent(permanent);setEditing('new')}}>+ {permanent?'Permanent issue':'Issue'}</button>
            {!permanent && <IssueDiscussionTimer/>}
          </div>
      <div className="list-toolbar" aria-label="Issue filters and sorting">
        <label className="sort-control">Person<select className="select" value={ownerFilter} onChange={event => setOwnerFilter(event.target.value)}><option value="">All people</option><option value="unassigned">Unassigned</option>{[...new Map(sectionRows.filter(issue => issue.ownerId).map(issue => [issue.ownerId, ownerName(issue) || 'Assigned person'])).entries()].sort((a,b) => compareNames(a[1],b[1])).map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <div className="seg issue-sort-buttons" role="group" aria-label="Sort issues">
          {[
            {key:'importance', reverse:'importance-asc', label:'Importance', forward:'Highest first', backward:'Lowest first', arrow:'↓'},
            {key:'newest', reverse:'oldest', label:'Date', forward:'Newest first', backward:'Oldest first', arrow:'↓'},
            {key:'owner', reverse:'owner-desc', label:'Name', forward:'Owner A–Z', backward:'Owner Z–A', arrow:'↑'},
          ].map(option => {
            const active = sort === option.key || sort === option.reverse
            const reversed = sort === option.reverse
            return <button type="button" key={option.key} aria-pressed={active} title={`${active && reversed ? option.backward : option.forward}. Click ${active ? 'to reverse' : 'to sort'}.`} onClick={() => setSort(current => current === option.key ? option.reverse : option.key)}>{option.label}{active && <span aria-hidden="true"> {reversed ? (option.arrow === '↓' ? '↑' : '↓') : option.arrow}</span>}</button>
          })}
        </div>
        {meetingWorkflow&&<label>Responsible team<select className="select" value={assignedTeam} onChange={e=>setAssignedTeam(e.target.value)}><option value="">All responsible teams</option><option value="unassigned">No team assigned</option>{companies.map(team=><option key={team.id} value={team.id}>{team.name}</option>)}</select></label>}

      </div>

      {!rows ? (
        <Loading what="Loading issues" />
      ) : sectionRows.length === 0 ? (
        <div className="card"><Empty title={permanent?'No permanent issues':'No new issues'}>Use the plus button to add an issue.</Empty></div>
      ) : (
        <div className="card card__body--flush">
          <div className="rows">
            {visible.length === 0 && <Empty title="No issues match this filter"/>}
            {visible.map(issue => (
              <div
                key={issue.id}
                {...rowEditor(()=>setEditing(issue),!!issue.readOnly||inlineId===issue.id)}
                className={'rowitem issue-row' + (overId === issue.id ? ' rowitem--dragover' : '') + (issue.status === 'solved' ? ' rowitem--done' : '')}
                draggable={!issue.readOnly && sort === 'manual' && inlineId !== issue.id}
                onDragStart={() => { dragId.current = issue.id }}
                onDragOver={e => { e.preventDefault(); setOverId(issue.id) }}
                onDragLeave={() => setOverId(o => (o === issue.id ? null : o))}
                onDrop={e => { e.preventDefault(); onDrop(issue.id,sort,sectionRows) }}
              >
                {sort === 'manual' && <span className="rowitem__grip" aria-hidden="true" title="Drag to reorder">⋮⋮</span>}
                <div className="rowitem__owner"><Avatar name={ownerName(issue)} id={issue.ownerId} sm/><PersonName name={ownerName(issue)} id={issue.ownerId}/></div>
                <time className="issue-date" dateTime={issue.createdDate || undefined} title="Created date">{issue.createdDate ? fmtDate(issue.createdDate) : '—'}</time>
                <IssuePriority issue={issue} companyId={targetCompanyId} disabled={inlineId === issue.id} onSaved={refresh}/>

                <div className="rowitem__main">
                {inlineId === issue.id && !issue.readOnly ? <IssueInlineEditor issue={issue} companyId={targetCompanyId} team={targetTeam} meetingScope={meetingScope} onCancel={() => setInlineId(null)} onSaved={() => {setInlineId(null); refresh()}}/> : <>
                  <div className="rowitem__title">
                    {issue.readOnly ? issue.title : <button type="button" className="rowitem__title-link" aria-label={`Edit issue ${issue.title}`} onClick={() => setEditing(issue)}>{issue.title}</button>}<FollowupContext hideOwner item={issue}/>
                    {issue.readOnly && <span className="pill pill--muted" title="Edit this issue in the original meeting if you have access.">Read only</span>}
                    {issue.recurrence && <span className="pill pill--muted" title={recurrenceLabel(issue.recurrence)}>{recurrenceLabel(issue.recurrence)}</span>}
                    {issue.origin && issue.origin.kind !== 'manual' && (
                      <span className="pill pill--muted" title={issue.origin.label}>
                        from {issue.origin.kind}
                      </span>
                    )}
                    {issue.status === 'solved' && <span className="pill pill--green"><span className="pill__glyph" aria-hidden="true">✓</span>solved</span>}
                  </div>
                  {issue.linkedTodoIds.length > 0 && <div className="rowitem__meta">
                    {issue.linkedTodoIds.length > 0 && (
                      <span>{issue.linkedTodoIds.length} linked to-do{issue.linkedTodoIds.length > 1 ? 's' : ''}</span>
                    )}
                  </div>}

                  <div id={`issue-details-${issue.id}`} hidden={!expanded.has(issue.id)}>
                  {issue.description && (
                    <div className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>{issue.description}</div>
                  )}
                  {issue.solution && (
                    <div style={{ fontSize: 12.5, marginTop: 4, color: 'var(--green)' }}>
                      <strong>Solved:</strong> {issue.solution}
                    </div>
                  )}
                  </div>
                  </>}
                </div>
                <div className="rowitem__end issue-actions">
                  {inlineId !== issue.id && (issue.description || issue.solution) && <button className="detail-toggle" aria-expanded={expanded.has(issue.id)} aria-controls={`issue-details-${issue.id}`} onClick={() => setExpanded(current => {const next = new Set(current); if (next.has(issue.id)) next.delete(issue.id); else next.add(issue.id); return next})}>{expanded.has(issue.id) ? 'Hide details' : 'Show details'}</button>}
                {issue.sourceUrl && /^https?:\/\//i.test(issue.sourceUrl) && <a className="btn btn--sm" href={issue.sourceUrl} target="_blank" rel="noopener noreferrer">Open Link</a>}
                {!issue.readOnly && <>

                  {issue.status === 'open' && (
                    <button className="btn btn--sm" onClick={() => setSolving(issue)}>Solved</button>
                  )}
                  <RowMenu>
                    {close => (
                      <>
                        <button onClick={() => { close(); setEditing(issue) }}>Edit issue</button>
                        <button onClick={() => {close();setInlineId(issue.id)}}>Edit inline</button>
                        <button onClick={() => { close(); setLinkFor(issue) }}>Create linked To-Do</button>
                        <button
                          onClick={async () => {
                            close()
                            const nextTerm = issue.term === 'short' ? 'long' : 'short'
                            try { await saveIssue({ companyId: targetCompanyId, id: issue.id, title: issue.title, term: nextTerm, rev: issue.rev }); refresh() }
                            catch (e: any) { setErr(e.message) }
                          }}
                        >
                          Move to {issue.term === 'short' ? 'long-term' : 'short-term'}
                        </button>
                        <hr />
                        <button
                          onClick={async () => {
                            close()
                            if (!confirm('Archive this issue? The record is kept.')) return
                            try { await archiveIssues([issue.id]); refresh() } catch (e: any) { setErr(e.message) }
                          }}
                        >
                          Archive
                        </button>
                      </>
                    )}
                  </RowMenu>
                </>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

        </section>
      })}

      {editing && (
        <IssueModal
          initial={editing === 'new' ? null : editing}
          defaultPermanent={newPermanent}
          companyId={targetCompanyId}
          team={targetTeam}
          term={term}
          defaultOwnerId={me.id}
          meetingScope={meetingScope}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); refresh() }}
        />
      )}

      {solving && (
        <SolveModal issue={solving} companyId={targetCompanyId} people={meetingScope ? meetingTeam : targetTeam} onClose={() => setSolving(null)} onSolved={() => { setSolving(null); refresh() }} />
      )}

      {linkFor && (
        <LinkedTodoModal
          issueId={linkFor.id}
          issueTitle={linkFor.title}
          issue={linkFor}
          companyId={targetCompanyId}
          people={meetingScope ? meetingTeam : targetTeam}
          onClose={() => setLinkFor(null)}
          onDone={refresh}
        />
      )}
    </div>
  )
}

export default memo(Issues)

export function IssuePriority({issue, companyId, disabled, onSaved}: {issue: Issue; companyId: string; disabled?: boolean; onSaved: () => void}) {
  const [value, setValue] = useState(issue.priority === null ? '' : String(issue.priority))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const errorId = useId()
  useEffect(() => {setValue(issue.priority === null ? '' : String(issue.priority))}, [issue.priority, issue.rev])
  async function save(next: string) {
    if (busy || disabled || issue.readOnly) return
    setValue(next); setBusy(true); setError('')
    try {
      await saveIssue({companyId, id: issue.id, rev: issue.rev, title: issue.title, priority: Number(next)})
      onSaved()
    } catch (error: unknown) {
      setValue(issue.priority === null ? '' : String(issue.priority))
      setError(error instanceof Error ? error.message : 'Could not save the ranking.')
    } finally {setBusy(false)}
  }
  return <div className="issue-priority" data-priority={value} onClick={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()} onDragStart={event => {event.preventDefault(); event.stopPropagation()}}>
    <select className={'rank rank-select' + (Number(value) >= 4 ? ' rank--top' : '')} aria-label={`Ranking for ${issue.title}`} aria-describedby={error ? errorId : undefined} aria-busy={busy} title={`Importance: ${priorityLabel(value ? Number(value) : null)} (1 lowest, 5 highest)`} value={value} disabled={busy || disabled || issue.readOnly} onChange={event => {void save(event.target.value)}}>
      {value === '' && <option value="" disabled>–</option>}
      {[1,2,3,4,5].map(rank => <option value={rank} key={rank}>{priorityLabels[rank]}</option>)}
    </select>
    <span className="rank-closed-value" aria-hidden="true">{value||'—'}<span>⌄</span></span>
    {error && <span id={errorId} className="issue-priority__error" role="alert">{error}</span>}
  </div>
}

export function IssueInlineEditor({issue, companyId, team, meetingScope, onCancel, onSaved}: {issue: Issue; companyId: string; team: any[]; meetingScope?:{meetingId:string;occurrenceDate:string}; onCancel: () => void; onSaved: () => void}) {
  const {companies,issueTeamMapping} = useApp()
  const canAssignTeams=issueTeamMapping&&(!issue.meetingId||!!meetingScope)
  const [teamIds,setTeamIds] = useState(() => (issue.assignedTeamIds ?? (meetingScope?[]:[companyId])).filter(id => companies.some(team => team.id === id)))
  const [title, setTitle] = useState(issue.title)
  const [description, setDescription] = useState(issue.description)
  const [permanent,setPermanent]=useState(!!issue.permanent)
  const [recurring,setRecurring]=useState(!!issue.recurrence)
  const [recurrence,setRecurrence]=useState<ItemRecurrence|null>(issue.recurrence||null)
  const [sourceUrl,setSourceUrl]=useState(issue.sourceUrl || '')
  const [priority, setPriority] = useState(issue.priority ?? 3)
  const [ownerId, setOwnerId] = useState(issue.ownerId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save() {
    if (!title.trim()) {setError('Enter an issue title.'); return}
    setBusy(true); setError(null)
    try {
      let schedule: ItemRecurrence | null = null
      try { schedule = recurrencePayload(recurring, recurrence) }
      catch (err: unknown) { setError(err instanceof Error ? err.message : 'Check the recurrence settings.'); setBusy(false); return }
      await saveIssue({companyId, id: issue.id, rev: issue.rev, title: title.trim(), description, permanent, recurrence: schedule, sourceUrl:validateSourceUrl(sourceUrl), priority, ownerId,...(canAssignTeams ? {assignedTeamIds:teamIds} : {}),...(meetingScope||{})}); onSaved()
    }
    catch (error: unknown) {setError(error instanceof Error ? error.message : 'Could not save the issue.')}
    finally {setBusy(false)}
  }
  return <form className="inline-issue-editor" aria-label="Edit issue inline" onSubmit={event => {event.preventDefault(); void save()}} onKeyDown={event => {if (event.key === 'Escape' && !busy) {event.stopPropagation(); onCancel()}}}>
    <ErrorBanner error={error}/>
    <fieldset className="edit-fields" disabled={busy}>
    <label>Issue title<VoiceDictationInput className="input" autoFocus value={title} disabled={busy} onChange={event => setTitle(event.target.value)}/></label>
    <label><input type="checkbox" checked={permanent} onChange={event=>setPermanent(event.target.checked)}/> Permanent issue</label>
    <label>Issue notes<VoiceDictationTextarea className="textarea" value={description} disabled={busy} onChange={event => setDescription(event.target.value)}/></label>
    <label>Link URL (optional)<VoiceDictationInput className="input" type="url" placeholder="https://" value={sourceUrl} onChange={event=>setSourceUrl(event.target.value)}/></label>
    <div className="inline-editor-fields"><label>Importance<select className="select" value={priority} disabled={busy} onChange={event => setPriority(Number(event.target.value))}>{[1,2,3,4,5].map(value => <option key={value} value={value}>{priorityLabels[value]}</option>)}</select></label><label>Owner<OwnerPicker team={team} value={ownerId} valueName={issue.ownerName || ''} onChange={id => {if (!busy) setOwnerId(id)}}/></label></div>
    <CadenceBuilder enabled={recurring} value={recurrence} onEnabledChange={setRecurring} onChange={setRecurrence}/>
    </fieldset>{canAssignTeams && <IssueTeamPicker teams={companies} selected={teamIds} onChange={setTeamIds} disabled={busy} allowEmpty={!!meetingScope} description={meetingScope?'Leave all teams unchecked to keep this issue private to the meeting. Selected teams see the same issue as a read-only row.':'Selected teams see the same issue. This does not give their members permission to edit it.'}/>}
    <div className="inline-editor-actions"><ArchiveItemButton companyId={companyId} type="issue" item={issue}
      busy={busy} setBusy={setBusy} setError={setError} onArchived={onSaved}/><button type="submit" className="btn btn--sm btn--primary" disabled={busy}>{busy ? 'Saving…' : 'Save issue'}</button><button type="button" className="btn btn--sm" disabled={busy} onClick={onCancel}>Cancel</button></div>
  </form>
}

export function IssueModal({
  initial, companyId, team, term, defaultOwnerId, onClose, onSaved, teamSelect, defaultPermanent=false, meetingScope,
}: {
  defaultPermanent?:boolean
  teamSelect?:React.ReactNode
  meetingScope?:{meetingId:string;occurrenceDate:string}
  initial: Issue | null
  companyId: string
  team: any[]
  term: 'short' | 'long'
  defaultOwnerId: string
  onClose: () => void
  onSaved: () => void
}) {
  const {companies,meetingWorkflow,issueTeamMapping}=useApp()
  const canAssignTeams=issueTeamMapping&&(!initial?.meetingId||!!meetingScope)
  const [teamIds,setTeamIds] = useState(() => (initial?.assignedTeamIds ?? (meetingScope?[]:[companyId])).filter(id => companies.some(team => team.id === id)))
  const [responsibleTeamId,setResponsibleTeam]=useState(initial?.responsibleTeamId??'')
  const [title, setTitle] = useState(initial?.title || '')
  const [description, setDescription] = useState(initial?.description || '')
  const [permanent,setPermanent]=useState(initial?.permanent??defaultPermanent)
  const [recurring,setRecurring]=useState(!!initial?.recurrence)
  const [recurrence,setRecurrence]=useState<ItemRecurrence|null>(initial?.recurrence||null)
  const [sourceUrl,setSourceUrl]=useState(initial?.sourceUrl || '')
  const [issueTerm, setIssueTerm] = useState(initial?.term || term)
  const [priority, setPriority] = useState(initial?.priority ?? 3)
  const [ownerId, setOwnerId] = useState(initial?.ownerId || defaultOwnerId || '')
  const [ownerName, setOwnerName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async () => {
    if (!title.trim()) { setErr('An issue needs a title.'); return }
    setBusy(true); setErr(null)
    try {
      let schedule: ItemRecurrence | null = null
      try { schedule = recurrencePayload(recurring, recurrence) }
      catch (error: any) { setErr(error.message || 'Check the recurrence settings.'); setBusy(false); return }
      await saveIssue({
        companyId, id: initial?.id, rev: initial?.rev,
        title: title.trim(), description, permanent, recurrence: schedule, sourceUrl:validateSourceUrl(sourceUrl), term: issueTerm, priority, ownerId, ownerName,...(meetingWorkflow?{responsibleTeamId}:{}),...(canAssignTeams ? {assignedTeamIds:teamIds} : {}),...(meetingScope||{}),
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
      title={initial ? 'Edit issue' : 'New issue'}
      onClose={onClose}
      footer={
        <>
          <ArchiveItemButton companyId={companyId} type="issue" item={initial}
            busy={busy} setBusy={setBusy} setError={setErr} onArchived={onSaved}/>
          <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn--primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </>
      }
    >
      <ErrorBanner error={err} onDismiss={() => setErr(null)} />{teamSelect}
      <label className="field"><span><input type="checkbox" checked={permanent} onChange={event=>setPermanent(event.target.checked)}/> Permanent issue</span></label>
      <div className="field">
        <label htmlFor="i-title">Issue</label>
        <VoiceDictationInput id="i-title" className="input" value={title} autoFocus onChange={e => setTitle(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="i-desc">Context <span className="faint">(optional)</span></label>
        <VoiceDictationTextarea id="i-desc" className="textarea" value={description} onChange={e => setDescription(e.target.value)} />
      </div>
      <label className="field">Link URL (optional)<VoiceDictationInput className="input" type="url" placeholder="https://" value={sourceUrl} onChange={event=>setSourceUrl(event.target.value)}/></label>
      <div className="row3 issue-form-options">
        <div className="field">
          <label htmlFor="i-term">List</label>
          <select id="i-term" className="select" value={issueTerm} onChange={e => setIssueTerm(e.target.value as any)}>
            <option value="short">Short-term</option>
            <option value="long">Long-term</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="i-pri">Importance (1 lowest, 5 highest)</label>
          <select id="i-pri" className="select" value={priority} onChange={e => setPriority(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{priorityLabels[n]}</option>)}
          </select>
        </div>
        <div className="field">
          {meetingWorkflow&&<label>Responsible team<select className="select" value={responsibleTeamId} onChange={e=>setResponsibleTeam(e.target.value)}><option value="">No team assigned</option>{companies.map(team=><option key={team.id} value={team.id}>{team.name}</option>)}</select></label>}
          <label>Owner</label>
          <OwnerPicker team={team} value={ownerId} valueName={ownerName} onChange={(id, n) => { setOwnerId(id); setOwnerName(n) }} />
        </div>
      </div>
      <CadenceBuilder enabled={recurring} value={recurrence} onEnabledChange={setRecurring} onChange={setRecurrence}/>
      {canAssignTeams && <IssueTeamPicker teams={companies} selected={teamIds} onChange={setTeamIds} disabled={busy} allowEmpty={!!meetingScope} description={meetingScope?'Leave all teams unchecked to keep this issue private to the meeting. Selected teams see the same issue as a read-only row.':'Selected teams see the same issue. This does not give their members permission to edit it.'}/>}
    </Modal>
  )
}

function SolveModal({ issue, companyId, people, onClose, onSolved }: { issue: Issue; companyId: string; people?: import('../api').PersonRef[]; onClose: () => void; onSolved: () => void }) {
  const issueTimer = useContext(IssueTimerContext)
  const [solution, setSolution] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [thenTodo, setThenTodo] = useState(true)
  const [solved, setSolved] = useState(false)

  const submit = async () => {
    setBusy(true); setErr(null)
    try {
      await solveIssue(issue.id, solution.trim(), issue.rev)
      issueTimer?.onSolved()
      if (thenTodo) setSolved(true)
      else { onSolved(); }
    } catch (e: any) {
      setErr(e.message); setBusy(false)
    }
  }

  if (solved) {
    return (
      <LinkedTodoModal
        issueId={issue.id}
        issueTitle={issue.title}
        issue={issue}
        companyId={companyId}
        people={people}
        onClose={() => { onSolved() }}
        onDone={() => { /* onClose handles the refresh */ }}
      />
    )
  }

  return (
    <Modal
      title="Solve this issue"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn--primary" onClick={submit} disabled={busy}>
            {busy ? 'Solving…' : thenTodo ? 'Solve, then add a To-Do' : 'Mark solved'}
          </button>
        </>
      }
    >
      <ErrorBanner error={err} onDismiss={() => setErr(null)} />
      <div className="field">
        <label htmlFor="s-sol">{issue.title}</label>
        <VoiceDictationTextarea
          id="s-sol" className="textarea" autoFocus value={solution}
          onChange={e => setSolution(e.target.value)}
          placeholder="What was the root cause, and what did you decide?"
        />
        <div className="field__hint">Discuss once, get to the root cause, end with an owner and an action.</div>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
        <input type="checkbox" checked={thenTodo} onChange={e => setThenTodo(e.target.checked)} />
        Create a linked To-Do — a solved issue almost always has one
      </label>
    </Modal>
  )
}
