import {useApp} from '../state'
import { useCallback, useEffect, useState } from 'react'
import { adminSetTeamAdmin, adminAudit, adminOverview, adminPeople, adminSaveTeam, adminSetMembership, adminTeam } from '../api'
import type { AdminMember, AdminPerson, AdminTeam, AuditRow } from '../api'
import { Avatar, Empty, ErrorBanner, Loading, Modal, RowMenu, firstLast } from '../lib/ui'
import {MemberProfileEditor} from './MyProfile'
import MemberPermissionsEditor from './MemberPermissions'
import MyNotifications from './MyNotifications'
import NotifyTesting from './NotifyTesting'
import SettingsForm from './Settings'
import ModuleScopeSettings from './ModuleScopeSettings'
import SeatTemplates from '../modules/SeatTemplates'
import PeopleImport from './PeopleImport'
import {getPeopleImportPreview,applyPeopleImportPreview} from '../api'
import BrandingSettings from './BrandingSettings'
import MeetingTypesAdmin from '../meetings/MeetingTypesAdmin'
import {VoiceDictationInput} from '../components/VoiceDictation'

/*
 * The admin side of Traction (ticket #269). Only the three hard-coded EOS
 * admins see this page; the endpoint refuses every admin action for anyone
 * else, so hiding it here is presentation, not the security.
 *
 * Admins configure — teams, who is on them, settings. They do NOT see a team's
 * data from here, and they don't see it anywhere else either unless they add
 * themselves to the team. Every change lands in the audit log.
 */

type Tab = 'teams' | 'people' | 'settings' | 'agendas' | 'notifications' | 'notifyTesting' | 'audit'

type Overview = Awaited<ReturnType<typeof adminOverview>>

export default function Admin({ onChanged }: { onChanged?: () => void }) {
  const {me,notifyTest}=useApp()
  const systemAdmin=!!me.isAdmin
  const [tab, setTab] = useState<Tab>('teams')
  const [ov, setOv] = useState<Overview | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(() => {
    setErr(null)
    adminOverview().then(setOv).catch(e => setErr(e.message))
  }, [])
  useEffect(() => { load() }, [load])

  // Keep the overview current from each write's reply, then let the app shell
  // re-read bootstrap in case the admin changed their own teams.
  const changed = useCallback((t?: AdminTeam) => {
    if (t) setOv(o => (o ? { ...o, teams: o.teams.some(x => x.id === t.id) ? o.teams.map(x => (x.id === t.id ? t : x)) : [...o.teams, t] } : o))
    onChanged?.()
  }, [onChanged])

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>Admin</h1>
          <div className="page__sub">
            Teams, who is on them, and settings. Being an admin doesn't show you a team's data — only being on the team does.
          </div>
        </div>
        <div className="page__actions">
          <div className="seg" role="group" aria-label="Admin section">
            {((systemAdmin?['teams', 'people', 'settings', 'agendas', 'notifications', ...(notifyTest?['notifyTesting']:[]), 'audit']:['teams']) as Tab[]).map(t => (
              <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                {t==='notifications'?'My Notifications':t==='notifyTesting'?'Email and Text Testing':t==='agendas'?'Meeting templates':t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <ErrorBanner error={err} onDismiss={() => setErr(null)} />

      {tab==='notifications'&&<MyNotifications embedded/>}
      {tab==='notifyTesting'&&systemAdmin&&notifyTest&&<NotifyTesting/>}
      {tab==='notifications'||tab==='notifyTesting'?null:!ov ? <Loading what="Loading teams" /> : (
        <>
          {tab === 'teams' && <TeamsTab ov={ov} onChanged={changed} onError={setErr} />}
          {systemAdmin && tab === 'people' && <PeopleTab ov={ov} onChanged={changed} onError={setErr} />}
          {systemAdmin && tab === 'settings' && <SettingsTab ov={ov} onChanged={() => { load(); onChanged?.() }} />}
          {systemAdmin && tab === 'agendas' && <MeetingTypesAdmin/>}
          {systemAdmin && tab === 'audit' && <AuditTab ov={ov} onError={setErr} />}
        </>
      )}
    </div>
  )
}

function teamLabel(t: AdminTeam): string {
  return t.kind === 'company' ? t.name : `${t.name} · ${t.homeName}`
}

// ------------------------------------------------------------------- Teams

function initials(name: string): string {
  const w = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean)
  return ((w[0]?.[0] || '') + (w.length > 1 ? w[w.length - 1][0] : w[0]?.[1] || '')).toUpperCase()
}

function plural(n: number, one: string) {
  return `${n} ${one}${n === 1 ? '' : 's'}`
}

// Master/detail: the team list on the left, the selected team's members on
// the right (stacked on a phone). A team is always selected, so the right side
// is never an empty void.
function TeamsTab({ ov, onChanged, onError }: { ov: Overview; onChanged: (t?: AdminTeam) => void; onError: (m: string) => void }) {
  const {me}=useApp()
  const [showArchived, setShowArchived] = useState(false)
  const [openId, setOpenId] = useState<string | null>(() => ov.teams.find(t => !t.archivedAt)?.id ?? null)
  const [creating, setCreating] = useState(false)
  const [savingTeam,setSavingTeam]=useState<string|null>(null)
  const [creationNotice,setCreationNotice]=useState('')
  const removeTeam=async(team:AdminTeam)=>{
    const restore=!!team.archivedAt
    if(!restore&&!confirm(`Delete "${team.name}"? This removes it from active team lists. Its data stays intact. You can restore it from Show archived.`))return
    setSavingTeam(team.id)
    try {const result=await adminSaveTeam({companyId:team.id,archived:!restore,rev:team.rev});onChanged(result.team);if(!restore&&openId===team.id)setOpenId(null)}
    catch(error:any){onError(error.message)}finally{setSavingTeam(null)}
  }

  const rows = ov.teams.filter(t => showArchived || !t.archivedAt)
  const groups: { label: string; teams: AdminTeam[] }[] = [
    { label: 'Company teams', teams: rows.filter(t => t.kind === 'company') },
    { label: 'Other teams', teams: rows.filter(t => t.kind !== 'company') },
  ]
  const archivedCount = ov.teams.filter(t => t.archivedAt).length
  const open = ov.teams.find(t => t.id === openId) || null

  return (
    <>
      <div className="split">
        <div className="card">
          <div className="card__head">
            <h2>Teams</h2>
            <span className="faint" style={{ fontSize: 12 }}>{rows.length}</span>
            <span className="card__end">
              {ov.companies.length>0&&<button className="btn btn--sm btn--primary" onClick={() => setCreating(true)}>+ New team</button>}
            </span>
          </div>
          <div className="card__body--flush">
            {groups.map(g => (
              <div key={g.label}>
                <div className="listsec">{g.label}</div>
                {g.teams.length === 0 ? (
                  <div className="listsec__empty">
                    {g.label === 'Other teams' && ov.companies.length>0
                      ? 'None yet. Use + New team for a group that spans companies, like a leadership or clinical team.'
                      : 'None.'}
                  </div>
                ) : g.teams.map(t => (
                  <div className="teamrow-actions" key={t.id}>
                  <button
                    className="teamrow"
                    aria-current={t.id === openId}
                    onClick={() => setOpenId(t.id)}
                  >
                    <span className="teamrow__mark" aria-hidden="true">{initials(t.name)}</span>
                    <span className="teamrow__main">
                      <span className="teamrow__name">{t.name}</span>
                      <span className="teamrow__meta">
                        {t.kind === 'custom' ? `on ${t.homeName}` : plural(t.memberCount, 'member')}
                        {t.archivedAt && <span className="pill pill--amber">archived</span>}
                        {!t.archivedAt && !t.eosActive && <span className="pill pill--amber">inactive</span>}
                      </span>
                    </span>
                    {t.kind === 'custom' && <span className="teamrow__count" title={plural(t.memberCount, 'member')}>{t.memberCount}</span>}
                  </button>
                  {me.isAdmin&&<RowMenu label={`Actions for ${t.name}`}>{close=><button role="menuitem" disabled={savingTeam!==null} className={t.archivedAt?'':'danger'} onClick={()=>{close();void removeTeam(t)}}>{t.archivedAt?'Restore team':'Delete team'}</button>}</RowMenu>}
                  </div>
                ))}
              </div>
            ))}
          </div>
          {archivedCount > 0 && (
            <div className="card__foot">
              <button className="btn btn--sm btn--ghost" aria-pressed={showArchived} onClick={() => setShowArchived(a => !a)}>
                {showArchived ? 'Hide archived' : `Show archived (${archivedCount})`}
              </button>
            </div>
          )}
        </div>

        <div className="split__detail">
          {open ? (
            <TeamEditor key={open.id} team={open} onChanged={onChanged} onError={onError} />
          ) : (
            <div className="card">
              <Empty title="No team selected">{ov.companies.length>0?'Select a team or create one.':'Select a team.'}</Empty>
            </div>
          )}
        </div>
      </div>

      {creationNotice&&<p role="status">{creationNotice}</p>}
      {creating && (
        <NewTeamModal
          companies={ov.companies}
          defaultCompanyId={ov.defaultCompanyId}
          onClose={() => setCreating(false)}
          onCreated={(team,canManageMembership,joinedTeam) => {
            setCreating(false)
            setCreationNotice(`Created ${team.name} in ${team.homeName}.`)
            if(canManageMembership){onChanged(team);setOpenId(team.id)}
            else if(joinedTeam)onChanged()
          }}
        />
      )}
    </>
  )
}

function TeamEditor({ team, onChanged, onError }: { team: AdminTeam; onChanged: (t?: AdminTeam) => void; onError: (m: string) => void }) {
  const {me}=useApp()
  const systemAdmin=!!me.isAdmin
  const canRemoveMembers=systemAdmin||(team.canRemoveMembers??!!me.isTeamAdmin)
  const [members, setMembers] = useState<AdminMember[] | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    adminTeam(team.id).then(r => setMembers(r.members)).catch(e => onError(e.message))
  }, [team.id, onError])
  useEffect(() => { load() }, [load])

  const setMember = async (personId: string, member: boolean) => {
    setBusy(true)
    try {
      const r = await adminSetMembership(team.id, personId, member, team.rev)
      onChanged(r.team)
      load()
    } catch (e: any) {
      if (e.current) onChanged(e.current)
      onError(e.message)
    } finally { setBusy(false) }
  }

  const archive = async (archived: boolean) => {
    if (archived && !confirm(`Delete "${team.name}"? This removes it from active team lists. Its data stays intact. You can restore it from Show archived.`)) return
    setBusy(true)
    try {
      const r = await adminSaveTeam({ companyId: team.id, archived, rev: team.rev })
      onChanged(r.team)
    } catch (e: any) { onError(e.message) } finally { setBusy(false) }
  }

  return (
    <div className="card">
      <div className="detailhead">
        <span className="teamrow__mark teamrow__mark--lg" aria-hidden="true">{initials(team.name)}</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2 className="detailhead__title">{team.name}</h2>
          <div className="detailhead__meta">
            <span>{team.kind === 'company' ? 'Company team' : `Team on ${team.homeName}`}</span>
            <span aria-hidden="true">·</span>
            <span>{plural(members?.length ?? team.memberCount, 'member')}</span>
            {team.archivedAt && <span className="pill pill--amber">archived</span>}
            {!team.archivedAt && !team.eosActive && <span className="pill pill--amber">inactive</span>}
          </div>
        </div>
        {systemAdmin && (
          <button className={'btn btn--sm' + (team.archivedAt ? '' : ' btn--ghost')} onClick={() => archive(!team.archivedAt)} disabled={busy}>
            {team.archivedAt ? 'Restore team' : 'Delete team'}
          </button>
        )}
      </div>
      <div className="card__body" style={{ borderBottom: '1px solid var(--border)' }}>
        {team.archivedAt ? (
          <div className="banner banner--warn"><div>This team is archived. Restore it to change who is on it.</div></div>
        ) : (
          <PersonSearch
            teamId={team.id}
            excludeIds={[...(members || []).map(m => m.id),...(!canRemoveMembers?[me.id]:[])]}
            actionLabel="Add"
            disabled={busy}
            onPick={p => setMember(p.id, true)}
          />
        )}
      </div>
      <div className="card__body--flush">
        {!members ? <Loading what="Loading members" /> : members.length === 0 ? (
          <Empty title="Nobody is on this team yet">
            Add people above. They see this team's scorecard, rocks, issues, to-dos and Tactical from their next page load.
          </Empty>
        ) : (
          <div className="rows">
            {members.map(m => (
              <div className="rowitem" key={m.id}>
                <Avatar name={m.name} id={m.id} />
                <div className="rowitem__main">
                  <div className="rowitem__title">
                    {firstLast(m)}
                    {m.former && <span className="pill pill--amber" title="No longer current staff, so they can't sign in to TenK">former staff</span>}
                  </div>
                  <div className="rowitem__meta">{m.email && <span>{m.email}</span>}</div>
                </div>
                {!team.archivedAt && canRemoveMembers && (
                  <div className="rowitem__end">
                    {systemAdmin && <label><input type="checkbox" aria-label={`Team admin: ${firstLast(m)}`} checked={!!team.adminIds?.includes(m.id)} disabled={busy||m.former} onChange={async event=>{const enabled=event.target.checked;setBusy(true);try{const result=await adminSetTeamAdmin(team.id,m.id,enabled,team.rev);onChanged(result.team)}catch(error:any){if(error.current)onChanged(error.current);onError(error.message)}finally{setBusy(false)}}}/> Team admin</label>}
                    {(systemAdmin || me.id !== m.id) && <button
                      className="btn btn--sm btn--ghost btn--danger"
                      disabled={busy}
                      onClick={() => { if (confirm(`Remove ${firstLast(m)} from ${team.name}?`)) setMember(m.id, false) }}
                    >Remove</button>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function NewTeamModal({ companies, defaultCompanyId, onClose, onCreated }: {
  companies: { id: string; name: string }[]
  defaultCompanyId?: string
  onClose: () => void
  onCreated: (t: AdminTeam,canManageMembership:boolean,joinedTeam:boolean) => void
}) {
  const [name, setName] = useState('')
  const [homeId, setHomeId] = useState(companies.find(company=>company.id===defaultCompanyId)?.id||companies[0]?.id||'')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async () => {
    setBusy(true); setErr(null)
    try {
      const r = await adminSaveTeam({ displayName: name.trim(), homeCompanyId: homeId })
      onCreated(r.team,r.canManageMembership!==false,!!r.joinedTeam)
    } catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <Modal
      title="New team"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn--primary" onClick={submit} disabled={busy || !name.trim() || !homeId}>
            {busy ? 'Creating…' : 'Create team'}
          </button>
        </>
      }
    >
      <ErrorBanner error={err} onDismiss={() => setErr(null)} />
      <div className="field">
        <label htmlFor="nt-name">Team name</label>
        <VoiceDictationInput id="nt-name" className="input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Clinical Directors" autoFocus />
      </div>
      <div className="field">
        <label htmlFor="nt-home">Home company</label>
        <select id="nt-home" className="select" value={homeId} onChange={e => setHomeId(e.target.value)}>
          {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="field__hint">
          This company stores the team's records and receives its Rock roll-ups. Choose the home company before you create the team.
        </div>
      </div>
    </Modal>
  )
}

// ------------------------------------------------------------------ People

function PeopleTab({ ov, onChanged, onError }: { ov: Overview; onChanged: (t?: AdminTeam) => void; onError: (m: string) => void }) {
  const [profileFor,setProfileFor]=useState<AdminPerson|null>(null)
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<AdminPerson[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const teams = ov.teams.filter(t => !t.archivedAt)

  useEffect(() => {
    const term = q.trim()
    if (term.length === 1) return
    const h = window.setTimeout(() => {
      adminPeople(term).then(r => setRows(r.rows)).catch(e => onError(e.message))
    }, 250)
    return () => window.clearTimeout(h)
  }, [q, onError])

  const toggle = async (p: AdminPerson, t: AdminTeam) => {
    const member = !p.teamIds.includes(t.id)
    setBusy(p.id + t.id)
    try {
      const r = await adminSetMembership(t.id, p.id, member, t.rev)
      onChanged(r.team)
      setRows(rs => (rs || []).map(x => (x.id !== p.id ? x : {
        ...x, teamIds: member ? [...x.teamIds, t.id] : x.teamIds.filter(id => id !== t.id),
      })))
    } catch (e: any) {
      if (e.current) onChanged(e.current)
      onError(e.message)
    } finally { setBusy(null) }
  }

  return (
    <div className="card">
      <div className="card__head">
        <h2>People</h2>{profileFor&&<Modal title={`Edit profile for ${firstLast(profileFor)}`} onClose={()=>setProfileFor(null)}>
          <MemberProfileEditor personId={profileFor.id} embedded onSaved={()=>{setProfileFor(null);onChanged()}}/>
          <h3>Permissions</h3>
          <MemberPermissionsEditor key={profileFor.id} personId={profileFor.id} teamIds={profileFor.teamIds}/>
        </Modal>}
        <span className="card__end faint" style={{ fontSize: 12.5 }}>
          {q.trim().length >= 2 ? 'Search results' : 'Everyone on a team, plus the admins'}
        </span>
      </div>
      <div className="card__body">
        <VoiceDictationInput
          className="input"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search current staff by name or email"
          aria-label="Search staff"
        />
      </div>
      <div className="card__body--flush">
        {!rows ? <Loading what="Loading people" /> : rows.length === 0 ? (
          <Empty title={q.trim() ? 'No current staff match' : 'Nobody is on a team yet'} />
        ) : (
          <div className="rows">
            {rows.map(p => (
              <div className="rowitem" key={p.id} style={{ alignItems: 'flex-start' }}>
                <Avatar name={p.name} id={p.id} />
                <div className="rowitem__main">
                  <div className="rowitem__title">
                    {firstLast(p)}
                    {!p.former&&<button className="btn btn--sm" onClick={()=>setProfileFor(p)} aria-label={`Edit profile for ${firstLast(p)}`}>Profile</button>}
                    {p.isAdmin && <span className="pill pill--muted">admin</span>}
                    {p.former && <span className="pill pill--amber">former staff</span>}
                  </div>
                  <div className="rowitem__meta">{p.email && <span>{p.email}</span>}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 6 }}>
                    {teams.map(t => (
                      <label key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                        <input
                          type="checkbox"
                          checked={p.teamIds.includes(t.id)}
                          disabled={busy !== null || (p.former && !p.teamIds.includes(t.id))}
                          onChange={() => toggle(p, t)}
                        />
                        {teamLabel(t)}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// A staff search box used to add someone to a team.
function PersonSearch({ excludeIds, actionLabel, disabled, onPick, teamId }: {
  teamId?:string
  excludeIds: string[]
  actionLabel: string
  disabled?: boolean
  onPick: (p: AdminPerson) => void
}) {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<AdminPerson[]>([])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) { setRows([]); return }
    const h = window.setTimeout(() => {
      adminPeople(term,teamId).then(r => setRows(r.rows.filter(p => !p.former))).catch(() => setRows([]))
    }, 250)
    return () => window.clearTimeout(h)
  }, [q,teamId])

  const shown = rows.filter(p => !excludeIds.includes(p.id))

  return (
    <div>
      <VoiceDictationInput
        className="input"
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder="Add someone — search current staff"
        aria-label="Search staff to add"
      />
      {shown.length > 0 && (
        <div className="rows" style={{ marginTop: 6, border: '1px solid var(--border)', borderRadius: 6 }}>
          {shown.slice(0, 8).map(p => (
            <div className="rowitem" key={p.id}>
              <Avatar name={p.name} id={p.id} sm />
              <div className="rowitem__main">
                <div className="rowitem__title">{firstLast(p)}</div>
                <div className="rowitem__meta">{p.email && <span>{p.email}</span>}</div>
              </div>
              <div className="rowitem__end">
                <button className="btn btn--sm" disabled={disabled} onClick={() => { onPick(p); setQ('') }}>{actionLabel}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Settings

function SettingsTab({ ov, onChanged }: { ov: Overview; onChanged: () => void }) {
  const live = ov.teams.filter(t => !t.archivedAt)
  const [id, setId] = useState(live[0]?.id || '')
  const team = live.find(t => t.id === id) || live[0]

  if (!team) return <Empty title="No teams yet" />

  return (
    <>
      <div className="card">
        <div className="card__body">
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="st-team">Team</label>
            <select id="st-team" className="select" value={team.id} onChange={e => setId(e.target.value)}>
              {live.map(t => <option key={t.id} value={t.id}>{teamLabel(t)}</option>)}
            </select>
          </div>
        </div>
      </div>
      <SettingsForm team={team} onSaved={onChanged} />
      <BrandingSettings onSaved={onChanged}/><ModuleScopeSettings/><SeatTemplates/><PeopleImport companies={live.filter(t=>t.kind==='company').map(t=>({id:t.id,name:t.name}))} loadPreview={getPeopleImportPreview} applyPreview={applyPeopleImportPreview}/>
    </>
  )
}

// ------------------------------------------------------------------- Audit

const ACTIONS: Record<string, string> = {
  'team.create': 'created the team',
  'team.rename': 'renamed the team',
  'team.settings': 'changed settings',
  'team.archive': 'archived the team',
  'team.restore': 'restored the team',
  'member.add': 'added',
  'member.remove': 'removed',
}

function AuditTab({ ov, onError }: { ov: Overview; onError: (m: string) => void }) {
  const [teamId, setTeamId] = useState('')
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const [more, setMore] = useState(false)

  useEffect(() => {
    setRows(null)
    adminAudit({ teamId: teamId || undefined }).then(r => { setRows(r.rows); setMore(r.more) }).catch(e => onError(e.message))
  }, [teamId, onError])

  return (
    <div className="card">
      <div className="card__head">
        <h2>Audit log</h2>
        <span className="card__end">
          <select className="select" style={{ width: 'auto' }} value={teamId} onChange={e => setTeamId(e.target.value)} aria-label="Filter by team">
            <option value="">All teams</option>
            {ov.teams.map(t => <option key={t.id} value={t.id}>{teamLabel(t)}</option>)}
          </select>
        </span>
      </div>
      <div className="card__body--flush">
        {!rows ? <Loading what="Loading the audit log" /> : rows.length === 0 ? (
          <Empty title="Nothing logged yet">Every change made on this page is recorded here.</Empty>
        ) : (
          <div className="rows">
            {rows.map((r, i) => (
              <div className="rowitem" key={i}>
                <div className="rowitem__main">
                  <div className="rowitem__title" style={{ fontWeight: 500 }}>
                    {r.actorName || 'Someone'} {ACTIONS[r.action] || r.action}
                    {r.personId ? <> <strong>{r.personName || r.personId}</strong> {r.action === 'member.add' ? 'to' : 'from'}</> : null}
                    {' '}<strong>{r.teamName || r.teamId}</strong>
                    {r.action === 'team.rename' && r.detail?.from?.name && r.detail?.to?.name && (
                      <span className="faint"> ({r.detail.from.name} → {r.detail.to.name})</span>
                    )}
                  </div>
                  <div className="rowitem__meta"><span className="mono">{r.at.replace('T', ' ').slice(0, 16)}</span></div>
                </div>
              </div>
            ))}
          </div>
        )}
        {more && <div className="faint" style={{ padding: '8px 14px', fontSize: 12.5 }}>Showing the newest 200. Filter by team to see older changes.</div>}
      </div>
    </div>
  )
}
