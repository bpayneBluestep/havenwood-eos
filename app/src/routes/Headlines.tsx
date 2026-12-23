import {rowEditor} from '../lib/rowEditor'
import QuickCreateButtons from '../components/QuickCreateButtons'
import {compareNames, compareDates} from '../lib/listModel'
import FollowupContext from '../meetings/FollowupContext'
import { Fragment, useCallback, useEffect, useState, useId, useRef } from 'react'
import { getHeadlines, peekHeadlines, saveHeadline, getHeadlineCascadeTeams, cascadeHeadline, markHeadlineRead, reviewMeetingHeadline } from '../api'
import type { Headline } from '../api'
import { useApp } from '../state'
import { Avatar, PersonName, Empty, ErrorBanner, Loading, Modal, OwnerPicker,fmtDate } from '../lib/ui'
import { DropToIssueModal } from '../components/DropToIssue'
import CadenceBuilder, {recurrencePayload} from '../components/CadenceBuilder'
import type {ItemRecurrence} from '../../../platform/itemRecurrence'
import AssignedTeamsField from '../components/AssignedTeamsField'
import {useVisiblePolling} from '../lib/useVisiblePolling'
import {useLiveSectionActive,useLiveSectionPreload} from '../meetings/LiveSectionContext'
import {reconcileRows} from '../lib/reconcileRows'
import {VoiceDictationInput, VoiceDictationTextarea} from '../components/VoiceDictation'
import {PermanentHeadlineOrganizer, PermanentHeadlineSections, PermanentSortOptions, usePermanentHeadlineOrganize} from '../components/PermanentHeadlineOrganize'
import {applyPermanentLayout, permanentRowsForSort, savePermanentHeadlineLayout} from '../lib/permanentHeadlineLayout'
import {normalizePermanentGroup, permanentGroupForTeam} from '../../../platform/permanentHeadlineOrder'

function headlineLinkLabel(headline:Headline) {
  const label=headline.sourceLabel?.trim()
  return !label||label.toLowerCase()==='open source'?'Open link':label
}

/*
 * One or two sentences. Good news and personnel news — the things a team should
 * hear but not discuss. If it needs discussing it becomes an Issue.
 *
 * Roll-forward is free: the L10 reads unread headlines, so anything not ticked
 * simply shows up again next week. No extra state and no scheduled job.
 */
export default function Headlines({embedded=false,companyId,initialRows}:{embedded?:boolean;companyId?:string;initialRows?:Headline[]}) {
  const { company } = useApp()
  const targetCompanyId=companyId||company.id
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [rows, setRows] = useState<Headline[] | null>(()=>initialRows||(!embedded && peekHeadlines(targetCompanyId, false)?.rows)||null)
  const [err, setErr] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [permanentNew,setPermanentNew]=useState(false)
  const [cascadeFor,setCascadeFor]=useState<Headline|null>(null)
  const [savingIds,setSavingIds]=useState<Record<string,boolean>>({})
  const [checked,setChecked]=useState<Record<string,boolean>>({})
  const [editing,setEditing]=useState<Headline|null>(null)
  const [detail, setDetail] = useState<Headline | null>(null)
  const [expandedDetails,setExpandedDetails]=useState<Record<string,boolean>>({})
  const detailsPrefix=useId()
  const detailToggle=(h:Headline)=>h.details?<button type="button" className="detail-toggle" aria-expanded={!!expandedDetails[h.id]} aria-controls={`${detailsPrefix}-${h.id}`} onClick={event=>{event.stopPropagation();setExpandedDetails(current=>({...current,[h.id]:!current[h.id]}))}}>{expandedDetails[h.id]?'Hide details':'Show details'}</button>:null
  const detailsBody=(h:Headline)=>expandedDetails[h.id]&&h.details?<div id={`${detailsPrefix}-${h.id}`} className="headline-details" role="region" aria-label={`Details for ${h.body.slice(0,80)}`}>{h.details}</div>:null
  const [sort, setSort] = useState('newest')
  const [permanentSort,setPermanentSort]=useState('newest')
  const [collapsedGroups,setCollapsedGroups]=useState<Record<string,boolean>>({})
  const [savingLayout,setSavingLayout]=useState(false)
  const [dropFor, setDropFor] = useState<Headline | null>(null)
  const requestVersion=useRef(0)
  const sectionActive=useLiveSectionActive('headlines')
  const preloadInactive=useLiveSectionPreload()
  const preloadAtMount=useRef(preloadInactive&&!sectionActive).current

  useEffect(()=>{if(embedded&&initialRows)setRows(previous=>reconcileRows(previous,initialRows))},[embedded,initialRows])

  const load = useCallback(async () => {
    const version=++requestVersion.current
    setErr(null)
    try {const result=await getHeadlines(targetCompanyId, unreadOnly);if(version===requestVersion.current)setRows(previous=>reconcileRows(previous,result.rows))}
    catch(e){if(version===requestVersion.current)setErr(e instanceof Error?e.message:String(e))}
  }, [targetCompanyId, unreadOnly])

  useEffect(() => { if(!embedded){setRows(peekHeadlines(targetCompanyId, unreadOnly)?.rows||null);void load()}else if(preloadAtMount&&!initialRows){void load()} return()=>{++requestVersion.current} }, [load,embedded,preloadAtMount,initialRows,targetCompanyId,unreadOnly])
  useVisiblePolling(load,10000,embedded&&sectionActive&&!savingLayout,!initialRows)

  const unread = rows ? rows.filter(r => !r.readDate) : []
  const ordered=(order:string)=>[...(rows||[])].sort((a,b)=>order === 'author' ? compareNames(a.createdByName, b.createdByName) : order === 'author-desc' ? compareNames(b.createdByName, a.createdByName) : compareDates(a.createdAt, b.createdAt, order === 'newest'))
  const visible=ordered(sort)
  const sortPermanentFallback=(list:Headline[], order:string)=>[...list].sort((a,b)=>order === 'author' ? compareNames(a.createdByName, b.createdByName) : order === 'author-desc' ? compareNames(b.createdByName, a.createdByName) : compareDates(a.createdAt, b.createdAt, order === 'newest'))
  const permanentRows=permanentRowsForSort(rows||[], targetCompanyId, permanentSort, sortPermanentFallback)
  const canOrganize=permanentRows.some(h=>!h.readOnly)
  const saveLayout=async(orderedIds:string[], groups?:Record<string,string>)=>{
    if(!rows)return
    const previous=rows
    setSavingLayout(true);setErr(null);setPermanentSort('custom')
    setRows(applyPermanentLayout(rows, targetCompanyId, orderedIds, groups))
    try{
      await savePermanentHeadlineLayout(targetCompanyId, previous, orderedIds, groups)
      const result=await getHeadlines(targetCompanyId, unreadOnly)
      setRows(result.rows)
      const saved=permanentRowsForSort(result.rows, targetCompanyId, 'custom', sortPermanentFallback).filter(h=>!h.readOnly).map(h=>h.id)
      const expected=orderedIds.filter(id=>!previous.find(row=>row.id===id)?.readOnly)
      if(expected.some((id,index)=>saved[index]!==id))throw Error('The team order was not saved. Reload and try again.')
    }catch(error:any){setRows(previous);setErr(error.message||'Could not save the permanent headline order.')}
    finally{setSavingLayout(false)}
  }
  const organize=usePermanentHeadlineOrganize({teamId:targetCompanyId, rows:rows||[], displayed:permanentRows, canOrganize, onLayout:saveLayout})

  return (
    <div className={embedded?"meeting-headlines":"page"}>
      <div className="page__head">
        <div>
          {!embedded&&<h1>Headlines</h1>}
          <div className="page__sub">
            Customer and employee news, one or two sentences.
          </div>
        </div>
        <div className="page__actions"><label className="sort-control">Sort headlines<select className="select" value={sort} onChange={event => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="author">Author A–Z</option><option value="author-desc">Author Z–A</option></select></label>
          <button className="btn" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(u => !u)}>
            {unreadOnly ? 'Show all' : `Unread only${unread.length ? ` (${unread.length})` : ''}`}
          </button>
          <QuickCreateButtons companyId={targetCompanyId} onSaved={load}/>
        </div>
      </div>

      <ErrorBanner error={err} onDismiss={() => setErr(null)} />

      <section className="card permanent-headlines" aria-label="Permanent headlines">
        <div className="card__head headline-ribbon"><h2>Permanent headlines</h2><label className="sort-control">Sort permanent headlines<select className="select" value={permanentSort} onChange={event=>setPermanentSort(event.target.value)}><PermanentSortOptions/></select></label><button className="btn btn--sm" onClick={()=>{setPermanentNew(true);setAdding(true)}}>+ Permanent headline</button></div>
        {canOrganize&&permanentRows.length>1&&<p className="muted permanent-headline-help">Drag a headline, or use Up and Down, to set a custom order for this team. Choose Custom order to see that saved order. Set a Section to group headlines.</p>}
        <PermanentHeadlineSections teamId={targetCompanyId} rows={permanentRows} custom={permanentSort==='custom'} collapsed={collapsedGroups} onToggle={name=>setCollapsedGroups(current=>({...current,[name]:!current[name]}))} organize={organize} canOrganize={canOrganize} renderRow={(h,index)=><Fragment key={h.id}><PermanentHeadlineOrganizer headline={h} index={index} total={permanentRows.length} over={organize.overId===h.id} canOrganize={canOrganize} organize={organize}><div className="permanent-headline rowitem--clickable" {...rowEditor(()=>setEditing(h),!!h.readOnly)}>
          <input type="checkbox" aria-label={`Reviewed: ${h.body}`} checked={!!checked[h.id]} onChange={async event=>{const complete=event.target.checked;try{await reviewMeetingHeadline(h.id,complete);setChecked(current=>({...current,[h.id]:complete}))}catch(error:any){setErr(error.message)}}}/>
          <button className="rowitem__title-link" title={h.body} onClick={()=>h.readOnly?setDetail(h):setEditing(h)}>{h.body.split(/\r?\n/)[0].replace(/\s*\(PERMANENT AGENDA ITEM\)/ig,'')}</button>
          {!h.readOnly&&<select className="select permanent-headline-group" aria-label={`Section for ${h.body.split(/\r?\n/)[0].replace(/\s*\(PERMANENT AGENDA ITEM\)/ig,'')}`} value={permanentGroupForTeam(h,targetCompanyId)} disabled={savingLayout} onClick={event=>event.stopPropagation()} onChange={event=>{const group=normalizePermanentGroup(event.target.value);void saveLayout(permanentRows.map(row=>row.id),{[h.id]:group})}}>
            <option value="">Uncategorized</option>
            {organize.groups.map(group=><option key={group} value={group}>{group}</option>)}
          </select>}
          {detailToggle(h)}
          {h.sourceUrl&&/^https?:\/\//i.test(h.sourceUrl)&&<a className="btn btn--sm" href={h.sourceUrl} target="_blank" rel="noopener noreferrer" onClick={event=>event.stopPropagation()}>{headlineLinkLabel(h)}</a>}
          <button className="btn btn--sm" onClick={()=>setDropFor(h)}>Drop to Issues</button><button className="btn btn--sm" onClick={()=>setCascadeFor(h)}>Cascade</button>
        </div></PermanentHeadlineOrganizer>{detailsBody(h)}</Fragment>}/>
        {rows&&!rows.some(h=>h.permanent??/PERMANENT AGENDA ITEM/i.test(h.body))&&<p className="muted">Add recurring review items and source links here.</p>}
      </section>
      <div className="card__head headline-ribbon headline-new-ribbon"><h2>New headlines</h2><label className="sort-control">Sort new headlines<select className="select" value={sort} onChange={event=>setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="author">Author A–Z</option><option value="author-desc">Author Z–A</option></select></label><button className="btn btn--sm" aria-label="Add new headline" onClick={()=>{setPermanentNew(false);setAdding(true)}}>+ Headline</button></div>
      {!rows ? (
        <Loading what="Loading headlines" />
      ) : rows.length === 0 ? (
        <div className="card">
          <Empty title="No headlines">
            Wins, losses, feedback, someone's good news. Anything the team should hear but doesn't
            need to debate.
          </Empty>
        </div>
      ) : (
        <div className="card card__body--flush">
          <div className="rows">
            {visible.filter(h=>!(h.permanent??/PERMANENT AGENDA ITEM/i.test(h.body))).map(h => (
              <Fragment key={h.id}><div className={'rowitem rowitem--clickable headline-row' + (h.readDate ? ' rowitem--done' : '')} key={h.id} {...rowEditor(()=>h.readOnly?setDetail(h):setEditing(h))}>
                <input type="checkbox" aria-label={`Complete headline: ${h.body}`} checked={!!h.readDate} disabled={!!savingIds[h.id]||h.readOnly} onClick={event=>event.stopPropagation()} onChange={async event=>{
                  const complete=event.target.checked;setSavingIds(ids=>({...ids,[h.id]:true}));
                  try{const result=await markHeadlineRead([h.id],!complete);if(result.marked!==1)throw Error('Headline was not updated. Reload and try again.');setRows(items=>items?.map(item=>item.id===h.id?{...item,readDate:complete?new Date().toISOString().slice(0,10):null}:item)||null)}catch(error:any){setErr(error.message)}finally{setSavingIds(ids=>({...ids,[h.id]:false}))}
                }}/>
                <div className="rowitem__owner"><Avatar name={h.ownerName||h.createdByName} id={h.ownerId||h.createdByName} sm/><PersonName name={h.ownerName||h.createdByName} id={h.ownerId}/></div>
                <time className="headline-date muted" dateTime={h.createdAt?.slice(0,10)} title="Publication date">{h.createdAt?fmtDate(h.createdAt.slice(0,10)):'—'}</time>
                <div className="rowitem__main">
                  <div className="rowitem__title">
                    <button type="button" className="rowitem__title-link headline-preview" aria-label={`Open headline: ${h.body.slice(0, 120)}`} onClick={event => {event.stopPropagation(); h.readOnly?setDetail(h):setEditing(h)}}>{h.body.split(/\r?\n/)[0].slice(0, 140)}{h.body.length > 140 || h.body.includes('\n') ? '…' : ''}</button><FollowupContext hideOwner item={h}/>

                  </div>

                </div>
                {<div className="rowitem__end" onClick={event => event.stopPropagation()}>
                  {h.sourceUrl&&/^https?:\/\//i.test(h.sourceUrl)&&<a className="btn btn--sm" href={h.sourceUrl} target="_blank" rel="noopener noreferrer">{headlineLinkLabel(h)}</a>}
                  {detailToggle(h)}
                  {!h.readOnly&&<button className="btn btn--sm" onClick={()=>setDropFor(h)}>Drop to Issues</button>}
                  {!h.readOnly&&<button className="btn btn--sm" onClick={()=>setCascadeFor(h)}>Cascade</button>}
                </div>}
              </div>{detailsBody(h)}</Fragment>
            ))}
          </div>
        </div>
      )}

      {detail && <Modal title="Headline details" onClose={() => setDetail(null)}><p className="muted"><PersonName name={detail.createdByName}/>{detail.createdAt ? ` · ${fmtDate(detail.createdAt.slice(0, 10))}` : ''}</p><div className="detail-body">{detail.body}</div>{detail.details&&<section aria-label="Headline detail body"><h3>Details</h3><div className="detail-body" style={{whiteSpace:'pre-wrap'}}>{detail.details}</div></section>}{detail.sourceUrl&&/^https?:\/\//i.test(detail.sourceUrl)&&<a className="btn" href={detail.sourceUrl} target="_blank" rel="noopener noreferrer">{headlineLinkLabel(detail)}</a>}{!detail.readOnly&&<button className="btn" onClick={()=>{setEditing(detail);setDetail(null)}}>Edit headline</button>}</Modal>}
      {editing&&<Modal title="Edit headline" onClose={()=>setEditing(null)}><HeadlineForm companyId={targetCompanyId} initial={editing} onDone={()=>{setEditing(null);load()}} onCancel={()=>setEditing(null)}/></Modal>}
      {cascadeFor&&<HeadlineCascadeDialog key={cascadeFor.id} headline={cascadeFor} companyId={targetCompanyId} onClose={()=>setCascadeFor(null)}/>}
      {adding && (
        <Modal title="New headline" onClose={() => setAdding(false)}>
          <HeadlineForm companyId={targetCompanyId} permanentDefault={permanentNew} onDone={() => { setAdding(false); load() }} onCancel={() => setAdding(false)} />
        </Modal>
      )}

      {dropFor && (
        <DropToIssueModal
          origin={{ kind: 'headline', id: dropFor.id, label: dropFor.body }}
          suggestedTitle={dropFor.body}
          onClose={() => setDropFor(null)}
        />
      )}
    </div>
  )
}

function HeadlineCascadeDialog({headline, companyId, onClose}: {headline: Headline; companyId: string; onClose: () => void}) {
  const {me} = useApp()
  const canSelectAll = me.isSuper && me.isAdmin
  const sourceCompanyId = headline.sourceCompanyId || headline.companyId
  const [teams, setTeams] = useState<{id: string; name: string}[] | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [published, setPublished] = useState<string[]>([])
  const [loadError, setLoadError] = useState('')
  const [failures, setFailures] = useState<{id: string; team: string; message: string}[]>([])
  const [busy, setBusy] = useState(false)
  const remainingTeams = teams?.filter(team => !published.includes(team.id)) ?? []
  const selectedTeams = remainingTeams.filter(team => selected.includes(team.id))
  const allSelected = remainingTeams.length > 0 && selectedTeams.length === remainingTeams.length

  useEffect(() => {
    let active = true
    getHeadlineCascadeTeams()
      .then(({rows}) => {
        if (!active) return
        // The originating team already has the headline. An org-wide cascade
        // can also reach the team showing a headline shared from another team.
        const sourceId = sourceCompanyId || companyId
        setTeams(rows.filter(team => team.id !== sourceId && (canSelectAll || team.id !== companyId)))
      })
      .catch(error => { if (active) setLoadError(error instanceof Error ? error.message : 'Could not load teams.') })
    return () => { active = false }
  }, [canSelectAll, companyId, sourceCompanyId])

  const publish = async () => {
    if (busy || !selectedTeams.length) return
    setBusy(true)
    setFailures([])
    const succeeded: string[] = []
    const failed: typeof failures = []
    for (const team of selectedTeams) {
      try {
        await cascadeHeadline(headline.id, team.id)
        succeeded.push(team.id)
      } catch (error) {
        failed.push({id: team.id, team: team.name, message: error instanceof Error ? error.message : 'Could not publish.'})
      }
    }
    setPublished(current => [...current, ...succeeded])
    setSelected(current => current.filter(id => !succeeded.includes(id)))
    setFailures(failed)
    setBusy(false)
    if (!failed.length) onClose()
  }

  return <Modal title="Cascade headline" onClose={() => { if (!busy) onClose() }} footer={<>
    <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
    <button type="button" className="btn btn--primary" disabled={busy || !selectedTeams.length} onClick={() => void publish()}>
      {busy ? 'Publishing…' : 'Publish headline'}
    </button>
  </>}>
    <p>Publish a separate copy to each selected team.</p>
    {loadError && <div role="alert"><ErrorBanner error={loadError}/></div>}
    {!teams && !loadError && <Loading what="Loading teams"/>}
    {teams?.length === 0 && <p className="muted">No other teams are available.</p>}
    {!!teams?.length && <fieldset className="field team-assignments" disabled={busy}>
      <legend>Teams</legend>
      {canSelectAll && <label>
        <input type="checkbox" checked={allSelected} disabled={!remainingTeams.length}
          ref={input => { if (input) input.indeterminate = selectedTeams.length > 0 && !allSelected }}
          onChange={event => setSelected(event.target.checked ? remainingTeams.map(team => team.id) : [])}/>
        <strong>All teams</strong>
      </label>}
      {teams.map(team => {
        const done = published.includes(team.id)
        return <label key={team.id}>
          <input type="checkbox" aria-label={done ? `${team.name}, published` : undefined} checked={done || selected.includes(team.id)} disabled={done} onChange={event => {
            const checked = event.target.checked
            setSelected(current => checked ? [...current, team.id] : current.filter(id => id !== team.id))
          }}/>
          {team.name}{done && <span className="muted">Published</span>}
        </label>
      })}
    </fieldset>}
    {!!failures.length && <div className="banner banner--error" role="alert">
      <div>
        <strong>Could not publish to these teams. Try again.</strong>
        <ul>{failures.map(({id, team, message}) => <li key={id}>{team}. {message}</li>)}</ul>
      </div>
    </div>}
  </Modal>
}

export function HeadlineForm({
  companyId, onDone, onCancel, initial, permanentDefault=false, meetingScope,
}: { companyId: string; initial?:Headline; permanentDefault?:boolean; meetingScope?:{meetingId:string;occurrenceDate:string}; onDone: () => void; onCancel?: () => void }) {
  const {team,teams,me,companies,itemTeamMapping}=useApp()
  const people=[...new Map(Object.values(teams||{current:team}).flat().map(person=>[person.id,person])).values()]
  const [ownerId,setOwnerId]=useState(initial?.ownerId||me.id)
  const [ownerName,setOwnerName]=useState(initial?.ownerName||me.name)
  const [body, setBody] = useState(initial?.body||'')
  const [details,setDetails]=useState(initial?.details||'')
  const privateMeetingScope=meetingScope||(initial?.meetingId?{meetingId:initial.meetingId,occurrenceDate:initial.occurrenceDate||''}:undefined)
  const [assignedTeamIds, setAssignedTeamIds] = useState<string[] | undefined>(initial?.assignedTeamIds ?? (privateMeetingScope?[]:[companyId]))
  const [permanent,setPermanent]=useState(initial?.permanent??permanentDefault)
  const [permanentGroup,setPermanentGroup]=useState(permanentGroupForTeam(initial||{id:''}, companyId))
  const [recurring,setRecurring]=useState(!!initial?.recurrence)
  const [recurrence,setRecurrence]=useState<ItemRecurrence|null>(initial?.recurrence||null)
  const [sourceUrl,setSourceUrl]=useState(initial?.sourceUrl||'')
  const [sourceLabel,setSourceLabel]=useState(!initial?.sourceLabel||initial.sourceLabel==='Open source'?'Open link':initial.sourceLabel)
  const type = initial?.type||'customer'
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async () => {
    if (!body.trim()) { setErr('A headline needs some words.'); return }
    if (!privateMeetingScope && !assignedTeamIds?.length) { setErr('Select at least one team where this headline can display.'); return }
    setBusy(true); setErr(null)
    try {
      let schedule: ItemRecurrence | null = null
      try { schedule = recurrencePayload(recurring, recurrence) }
      catch (error: any) { setErr(error.message || 'Check the recurrence settings.'); setBusy(false); return }
      await saveHeadline({ companyId, id:initial?.id,rev:initial?.rev,body: body.trim(), details, type, permanent, recurrence: schedule, sourceUrl,sourceLabel,ownerId,ownerName,...(permanent?{permanentGroup:normalizePermanentGroup(permanentGroup),permanentGroups:{...(initial?.permanentGroups||{}),[companyId]:normalizePermanentGroup(permanentGroup)}}:{}),...(privateMeetingScope?privateMeetingScope:{}),...(!privateMeetingScope||itemTeamMapping?{assignedTeamIds}:{}) }); setBody(''); onDone()
    }
    catch (e: any) { setErr(e.message); }
    finally { setBusy(false) }
  }

  return (
    <>
      <ErrorBanner error={err} onDismiss={() => setErr(null)} />
      <div className="field">
        <label htmlFor="h-body">Headline</label>
        <VoiceDictationTextarea
          id="h-body" className="textarea" autoFocus value={body}
          onChange={e => setBody(e.target.value)}
          placeholder="Two families completed the parent workshop and asked to co-lead the next one."
        />
        <div className="field__hint">One or two sentences. If it needs discussion, make it an Issue.</div>
      </div>
      <div className="field"><label htmlFor="h-details">Details (optional)</label><VoiceDictationTextarea id="h-details" aria-describedby="h-details-hint" className="textarea" value={details} onChange={event=>setDetails(event.target.value)} placeholder="Add background, notes, or other details."/><span id="h-details-hint" className="field__hint">Hidden from the list. Open the headline to review these details.</span></div>
      {(!privateMeetingScope||itemTeamMapping) && <AssignedTeamsField teams={companies} selected={assignedTeamIds} defaultTeamId={companyId} onChange={setAssignedTeamIds} disabled={busy} allowEmpty={!!privateMeetingScope} description={privateMeetingScope?'Leave all teams unchecked to keep this headline private to the meeting. Selected teams can see it as a read-only headline without meeting details.':undefined} />}
      <label className="field">Owner<OwnerPicker team={people} value={ownerId} valueName={ownerName} onChange={(id,name)=>{setOwnerId(id);setOwnerName(name)}}/></label>
      <label className="field"><span><input type="checkbox" checked={permanent} onChange={event=>setPermanent(event.target.checked)}/> Permanent review item</span></label>
      {permanent&&<label className="field">Section<VoiceDictationInput className="input" aria-label="Section" value={permanentGroup} onChange={event=>setPermanentGroup(event.target.value)} maxLength={40} placeholder="Optional group, such as People or Ops"/><span className="field__hint">Permanent headlines with the same section appear together in Custom order.</span></label>}
      <CadenceBuilder enabled={recurring} value={recurrence} onEnabledChange={setRecurring} onChange={setRecurrence}/>
      <label className="field">Source URL<VoiceDictationInput className="input" type="url" placeholder="https://" value={sourceUrl} onChange={event=>setSourceUrl(event.target.value)}/></label>
      <label className="field">Link button label<VoiceDictationInput className="input" value={sourceLabel} onChange={event=>setSourceLabel(event.target.value)} maxLength={60}/></label>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        {onCancel && <button className="btn" onClick={onCancel} disabled={busy}>Cancel</button>}
        <button className="btn btn--primary" onClick={submit} disabled={busy || !body.trim()}>
          {busy ? 'Saving…' : initial?'Save headline':'Add headline'}
        </button>
      </div>
    </>
  )
}
