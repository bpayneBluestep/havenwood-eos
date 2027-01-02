import TeamSelector from './lib/TeamSelector'
import {Component, lazy, Suspense, useEffect, useState} from 'react'
import type {ErrorInfo, ReactNode} from 'react'
import type {MouseEvent} from 'react'
import {applyTheme, getPreferredTheme, saveTheme} from './lib/theme'
import type {Theme} from './lib/theme'
import {BHAG} from './lib/brand'
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AppProvider, useApp } from './state'
import { Avatar,PersonName } from './lib/ui'
import { logout, prefetchRouteReads } from './api'
import LiveMeetingLink from './components/LiveMeetingLink'

// Fetch only static code. Page components still request fresh, authorized data.
const pages = {
  '/': () => import('./routes/My90'),
  '/scorecard': () => import('./routes/Scorecard'),
  '/rocks': () => import('./routes/Rocks'),
  '/issues': () => import('./routes/Issues'),
  '/todos': () => import('./routes/Todos'),
  '/headlines': () => import('./routes/Headlines'),
  '/meetings': () => import('./routes/Meetings'),
  '/vision': () => import('./routes/Vision'),
  '/directory': () => import('./routes/Directory'),
  '/accountability': () => import('./routes/Accountability'),
}

function warmPage(path: string, companyId?: string) {
  if (!Object.prototype.hasOwnProperty.call(pages, path)) return
  const connection = (navigator as Navigator & {connection?: {saveData?: boolean}}).connection
  if (connection?.saveData) return
  // A failed speculative load must not interrupt the current screen.
  void pages[path as keyof typeof pages]().catch(() => {})
  if (companyId) prefetchRouteReads(path, companyId)
}

const My90 = lazy(pages['/'])
const Scorecard = lazy(pages['/scorecard'])
const Rocks = lazy(pages['/rocks'])
const Issues = lazy(pages['/issues'])
const Todos = lazy(pages['/todos'])
const Headlines = lazy(pages['/headlines'])
const Meetings = lazy(pages['/meetings'])
const MeetingPreview = lazy(() => import('./routes/MeetingPreview'))
const Meeting = lazy(() => import('./routes/Meeting'))
const MyNotifications = lazy(() => import('./routes/MyNotifications'))
const MyProfile = lazy(() => import('./routes/MyProfile'))
const Directory = lazy(pages['/directory'])
const Accountability = lazy(pages['/accountability'])
const Vision = lazy(pages['/vision'])
const WorkDetail = lazy(() => import('./routes/WorkDetail'))
const NotFound = lazy(() => import('./routes/NotFound'))
const TeamArchive = lazy(() => import('./routes/TeamArchive'))
const Admin = lazy(() => import('./routes/Admin'))

// The main tools follow the Tactical meeting agenda after My Dashboard.
const NAV: { to: string; label: string; icon: string; end?: boolean }[] = [
  { to: '/', label: 'My Dashboard', icon: '◆', end: true },
  { to: '/headlines', label: 'Headlines', icon: '❝' },
  { to: '/rocks', label: 'Rocks', icon: '◈' },
  { to: '/scorecard', label: 'Scorecard', icon: '▦' },
  { to: '/todos', label: 'Action Items', icon: '✓' },
  { to: '/issues', label: 'Issues', icon: '◉' },
  { to: '/vision', label: 'Vision & Plan', icon: '◇' },
  { to: '/accountability', label: 'Accountability Chart', icon: '⊞' },
  { to: '/directory', label: 'Directory', icon: '◉' },
]

const MEETING: { to: string; label: string; icon: string; end?: boolean }[] = [
  { to: '/meetings', label: 'Meetings', icon: '◎' },
]

export default function App() {
  // Download the requested page while the server checks the session.
  useEffect(() => warmPage(window.location.pathname), [])
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}

function Shell() {
  const { me, company, companies, setCompanyId, reload, branding } = useApp()
  const loc = useLocation()
  const navigate = useNavigate()
  const [theme,setTheme]=useState<Theme>(getPreferredTheme)
  useEffect(()=>applyTheme(theme),[theme])
  useEffect(()=>{const id=new URLSearchParams(loc.search).get('team');if(id&&companies.some(c=>c.id===id)&&id!==company.id)setCompanyId(id)},[loc.search,companies,company.id,setCompanyId])
  useEffect(() => { prefetchRouteReads(loc.pathname, company.id) }, [loc.pathname, company.id])

  const title =
    [...NAV, ...MEETING].find(n => (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to)))?.label ||
    (loc.pathname.startsWith('/archive') ? 'Archive' : loc.pathname.startsWith('/my-profile') ? 'My Profile' : loc.pathname.startsWith('/my-notifications') ? 'My Notifications' : loc.pathname.startsWith('/admin') ? 'Admin' : 'TenK')

  // Same-route Meetings clicks otherwise leave the open conclusion/live view mounted.
  // Force a clean lobby entry so the nav always returns to the top-level Meetings page.
  const openMeetingsLobby = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!loc.pathname.startsWith('/meetings')) return
    event.preventDefault()
    navigate('/meetings', { replace: true, state: { meetingsLobby: Date.now() } })
  }

  return (
    <div className="shell">
      <nav className="nav" aria-label="Tools">
        <div className="nav__brand">
          <span className="nav__mark" aria-hidden="true">{branding?.logo?<img src={branding.logo} alt=""/>:'10K'}</span>
          <span>
            <div className="nav__name" title={BHAG} tabIndex={0}>TenK</div>
            <div className="nav__sub">from crisis to capability</div>
          </span>
        </div>

        <div className="nav__list">
          <div className="nav__group">
            {NAV.map(n => (
              <NavLink key={n.to} to={n.to} onFocus={() => warmPage(n.to, company.id)} onPointerDown={() => warmPage(n.to, company.id)} end={n.end}>
                <span className="nav__ico" aria-hidden="true">{n.icon}</span>
                {n.label}
              </NavLink>
            ))}
          </div>

          <div className="nav__group">
            <div className="nav__section">Meeting</div>
            {MEETING.map(n => (
              <NavLink key={n.to} to={n.to} onFocus={() => warmPage(n.to, company.id)} onPointerDown={() => warmPage(n.to, company.id)} onClick={n.to === '/meetings' ? openMeetingsLobby : undefined}>
                <span className="nav__ico" aria-hidden="true">{n.icon}</span>
                {n.label}
              </NavLink>
            ))}
            <LiveMeetingLink/>
          </div>

          <div id="live-meeting-sidebar" />

          <div className="nav__group">
            <NavLink to="/my-profile"><span className="nav__ico" aria-hidden="true">◉</span>My Profile</NavLink>
            <NavLink to="/my-notifications"><span className="nav__ico" aria-hidden="true">♧</span>My Notifications</NavLink>
          </div>
          {/* Admin (teams, people, settings, audit) is for the three hard-coded
              EOS admins only (ticket #269). The endpoint refuses everyone else;
              hiding it here just keeps it out of their way. */}
          {(me.isAdmin || me.isTeamAdmin || me.canConfigureTeams) && (
            <div className="nav__group">
              <div className="nav__section">Admin</div>
              <NavLink to="/admin">
                <span className="nav__ico" aria-hidden="true">⚙</span>
                Teams &amp; settings
              </NavLink>
            </div>
          )}
        </div>

        <div className="nav__foot">
          {company.kind === 'custom' ? company.name : company.settings.displayName || company.name}
        </div>
      </nav>

      <div className="main">
        <header className="topbar">
          <span className="topbar__title">{title}</span>

          {!loc.pathname.startsWith('/meetings') && <TeamSelector />}
          <span className="topbar__meta nowrap">{company.periods.week} · {company.periods.quarter}</span>

          <div className="topbar__end">
            <button className="btn theme-toggle" type="button" aria-label={theme==='dark'?'Switch to light mode':'Switch to dark mode'} title={theme==='dark'?'Switch to light mode':'Switch to dark mode'} onClick={()=>{const next=theme==='dark'?'light':'dark';setTheme(next);saveTheme(next)}}>
              <span aria-hidden="true">{theme==='dark'?'☀':'☾'}</span>{theme==='dark'?'Dark':'Light'}
            </button>
            {me.isSuper && (
              <button className="btn" onClick={openTemporaryLogin} title="Sign in as another user to test what they see">
                Log in as…
              </button>
            )}
            <span className="topbar__meta nowrap" title={me.email}><PersonName name={me.name} id={me.id}/></span>
            <Avatar name={me.name} id={me.id || me.userId} />
            <button className="btn" onClick={signOut}>Sign out</button>
          </div>
        </header>

        <RouteChunkBoundary key={loc.pathname}>
        <Suspense fallback={<div className="loading" role="status"><span className="spinner" aria-hidden="true"/><span>Loading page…</span></div>}>
        <Routes>
          <Route path="/" element={<My90 />} />
          <Route path="/scorecard" element={<Scorecard />} />
          <Route path="/rocks" element={<Rocks />} />
          <Route path="/issues" element={<Issues />} />
          <Route path="/todos" element={<Todos />} />
          <Route path="/my-profile" element={<MyProfile/>} />
          <Route path="/work" element={<WorkDetail/>}/><Route path="/vision" element={<Vision/>}/><Route path="/accountability" element={<Accountability/>}/><Route path="/directory" element={<Directory/>} />
          <Route path="/my-notifications" element={<MyNotifications />} />
          <Route path="/headlines" element={<Headlines />} />
          <Route path="/l10" element={<Navigate to="/meetings" replace />} />
          <Route path="/meetings" element={<Meetings />} />
          <Route path="/meetings/preview" element={<MeetingPreview />} />
          <Route path="/archive" element={<TeamArchive />} />
          <Route path="/meetings/:id" element={<Meeting />} />
          {(me.isAdmin || me.isTeamAdmin || me.canConfigureTeams) && <Route path="/admin" element={<Admin onChanged={reload} />} />}
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </RouteChunkBoundary>
      </div>
    </div>
  )
}

class RouteChunkBoundary extends Component<{children: ReactNode},{failed: boolean}> {
  state = {failed: false}

  static getDerivedStateFromError() {
    return {failed: true}
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // A chunk can be missing after a deployment or fail during a network drop.
    // A full reload asks GitSite for the current index and asset manifest again.
  }

  render() {
    if (this.state.failed) {
      return <div className="page"><div className="banner banner--error" role="alert"><div><div className="banner__b">This page could not load.</div>Reload the page and try again.</div><button className="btn" onClick={()=>window.location.reload()}>Reload page</button></div></div>
    }
    return this.props.children
  }
}

/*
 * Super-only: BlueStep's Temporary Login (ported from ec-crm's Tools menu). It
 * switches this browser's session to another user. Traction isn't mounted in a
 * BlueStep page, so there's no doPopup global — open it ourselves, and reload
 * when it closes so the app re-reads who the session now belongs to.
 */
function openTemporaryLogin() {
  const w = window.open('/shared/login/templogin.jsp', 'traction-templogin', 'width=550,height=400,resizable=yes,scrollbars=yes')
  if (!w) { alert('Allow pop-ups for this site to use Temporary Login.'); return }
  const t = window.setInterval(() => {
    if (w.closed) { window.clearInterval(t); window.location.reload() }
  }, 500)
}

// Ends the BlueStep session and reloads into Traction's own sign-in form. After
// a Temporary Login, this is how you get back to your own account.
async function signOut() {
  await logout()
  window.location.reload()
}
