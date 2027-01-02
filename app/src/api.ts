import {meetingActivityEnvelope,currentMeetingActivityScope} from './lib/meetingActivityScope'
import {planRecurringCompletion} from '../../platform/itemRecurrence'
import {todoAssigneeIds} from '../../platform/todoAssignees'
import {todayIso} from './lib/ui'
/*
 * The single seam between this SPA and the platform. Everything that reads or
 * writes data goes through the Traction Maestro endpoint as one action envelope:
 *
 *   request  GET  /b/traction?action=<name>
 *            POST /b/traction   { action, ...fields }
 *   reply    { ok: true, data } | { ok: false, error, detail }
 *
 * Same-origin fetch, so the BlueStep session cookie rides along automatically.
 * No component fetches directly — if a screen needs data, it needs a function here.
 */

const MAESTRO_URL = '/b/traction'

export class ApiError extends Error {
  code: string
  status: number
  /** True when the failure means "you aren't signed in", not "the call broke". */
  needsLogin: boolean
  /** Signed in, but not on any EOS team: the endpoint answered AUTH_REQUIRED itself. */
  noAccess: boolean
  /** On STALE, the server's current copy of the entity so the UI can re-render. */
  current: any

  constructor(message: string, opts: { code?: string; status?: number; needsLogin?: boolean; noAccess?: boolean; current?: any } = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = opts.code || 'REQUEST_FAILED'
    this.status = opts.status ?? 0
    this.needsLogin = !!opts.needsLogin
    this.noAccess = !!opts.noAccess
    this.current = opts.current ?? null
  }
}

async function handle(res: Response): Promise<any> {
  let json: any = null
  try {
    json = await res.json()
  } catch {
    // Non-JSON means we never reached the endpoint's own code. Distinguish the
    // two ways that happens, because they need OPPOSITE fixes:
    //   * the platform bounced us to the login page -> sign in
    //   * the endpoint itself failed before running -> it isn't compiled
    // A 5xx is NOT a login problem, even though it also arrives as HTML.
    const bouncedToLogin = res.status === 401 || (res.redirected && res.status < 400)
    if (bouncedToLogin) {
      throw new ApiError('Sign in to BlueStep to load this data.', {
        code: 'AUTH_REQUIRED', status: res.status, needsLogin: true,
      })
    }
    if (res.status >= 500) {
      throw new ApiError(
        `TenK returned HTTP ${res.status} with a non-JSON body. A bare "Error" here ` +
        `means the endpoint exists on the platform but no compiled code is published — the ` +
        `live snapshot needs scripts/app.js, not just a draft.`,
        { code: 'NOT_PUBLISHED', status: res.status },
      )
    }
    throw new ApiError(`TenK returned a non-JSON response (HTTP ${res.status}).`, {
      code: 'NON_JSON', status: res.status,
    })
  }

  if (!json || json.ok !== true) {
    const code = json?.error || 'REQUEST_FAILED'
    const detail = json?.detail || `Request failed (HTTP ${res.status}).`
    // A JSON AUTH_REQUIRED came from the endpoint's own code, so the session is
    // signed in (Login mode redirects a signed-out one before the code runs) —
    // it means "no Traction access", not "sign in".
    throw new ApiError(detail, {
      code,
      status: res.status,
      noAccess: code === 'AUTH_REQUIRED',
      current: json?.data?.current ?? null,
    })
  }
  return json.data
}

type ReadParams = Record<string, string | number | boolean | undefined>

/*
 * Reads stay network-fresh after a short reuse window. The window lets a
 * startup prefetch and the page that mounts a moment later share one response
 * instead of paying the endpoint twice. Polling intervals are longer than this
 * window, and every successful write clears the cache so a save cannot be
 * followed by a stale read.
 */
const READ_REUSE_MS = 2500
const readCache = new Map<string, { at: number; data: unknown; inflight?: Promise<unknown> }>()

function readKey(action: string, params: ReadParams = {}): string {
  const clean: Record<string, string> = { action }
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') clean[k] = String(v)
  }
  return new URLSearchParams(clean).toString()
}

export function peekRead<T = any>(action: string, params: ReadParams = {}): T | undefined {
  const hit = readCache.get(readKey(action, params))
  return hit && 'data' in hit && hit.data !== undefined ? hit.data as T : undefined
}

export function clearReadCache(): void {
  readCache.clear()
}

async function fetchRead(action: string, params: ReadParams): Promise<any> {
  const clean: Record<string, string> = { action }
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') clean[k] = String(v)
  }
  let res: Response
  try {
    res = await fetch(`${MAESTRO_URL}?${new URLSearchParams(clean)}`, {
      headers: { Accept: 'application/json' },
      credentials: 'include',
      cache: 'no-store',
    })
  } catch {
    throw new ApiError('Could not reach TenK. Check your connection.', { code: 'NETWORK' })
  }
  return handle(res)
}

export async function get(action: string, params: ReadParams = {}): Promise<any> {
  const key = readKey(action, params)
  const hit = readCache.get(key)
  if (hit?.inflight) return hit.inflight
  if (hit && hit.data !== undefined && Date.now() - hit.at < READ_REUSE_MS) return hit.data

  const inflight = fetchRead(action, params).then(data => {
    if (readCache.get(key)?.inflight === inflight) {
      readCache.set(key, { at: Date.now(), data })
    }
    return data
  }, error => {
    if (readCache.get(key)?.inflight === inflight) {
      if (hit?.data !== undefined) readCache.set(key, { at: hit.at, data: hit.data })
      else readCache.delete(key)
    }
    throw error
  })
  readCache.set(key, { at: hit?.at || 0, data: hit?.data, inflight })
  return inflight
}

export async function post(action: string, payload: Record<string, unknown> = {}): Promise<any> {
  let res: Response
  try {
    res = await fetch(MAESTRO_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ action, ...meetingActivityEnvelope(action), ...payload }),
    })
  } catch {
    throw new ApiError('Could not reach TenK. Check your connection.', { code: 'NETWORK' })
  }
  const data = await handle(res)
  // Presence heartbeats and a few POST reads do not change list data. Other
  // live-session commands still clear the cache because they can change meetings.
  const presenceOnly = action === 'liveSessionAction' && payload.command === 'presence'
  if (!presenceOnly && !READ_ONLY_POSTS.has(action)) clearReadCache()
  return data
}

const READ_ONLY_POSTS = new Set(['toolBranding', 'peopleImportPreview', 'resolveModuleLink'])

/** Send a short, normalized audio clip to BlueStep. Audio stays in the browser until this call. */
export async function transcribeVoiceDictation(pcm16: ArrayBuffer, onPartial?: (text: string) => void): Promise<string> {
  let res: Response
  try {
    res = await fetch(`${MAESTRO_URL}?action=voiceDictate`, {
      method: 'POST',
      headers: {
        Accept: 'application/x-ndjson, application/json',
        'Content-Type': 'audio/pcm;rate=24000;channels=1',
      },
      credentials: 'include',
      cache: 'no-store',
      body: pcm16,
    })
  } catch {
    throw new ApiError('Could not reach TenK. Check your connection.', { code: 'NETWORK' })
  }
  const contentType = res.headers?.get('content-type')?.toLowerCase() || ''
  if (!contentType.includes('application/x-ndjson')) {
    const data = await handle(res)
    const text = typeof data?.text === 'string' ? data.text.trim() : ''
    if (!text) throw new ApiError('No speech was recognized. Record a new clip or type your text.', { code: 'DICTATION_EMPTY', status: res.status })
    onPartial?.(text)
    return text
  }

  if (!res.ok) throw new ApiError(`Dictation failed (HTTP ${res.status}).`, {code:'DICTATION_FAILED',status:res.status})
  if (!res.body) throw new ApiError('The transcript stream ended early. Record a new clip or type your text.', {code:'DICTATION_FAILED',status:res.status})
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let partial = ''
  let transcript = ''
  let completed = false
  const readEvent = (line: string) => {
    if (!line.trim()) return
    let event: any
    try { event = JSON.parse(line) } catch { throw new ApiError('The transcript response was invalid. Record a new clip or type your text.', {code:'DICTATION_FAILED',status:res.status}) }
    if (event.type === 'delta' && typeof event.text === 'string') {
      partial += event.text
      onPartial?.(partial)
    } else if (event.type === 'done' && typeof event.text === 'string') {
      transcript = event.text.trim()
      if (transcript && transcript !== partial) onPartial?.(transcript)
      completed = true
    } else if (event.type === 'error') {
      throw new ApiError(typeof event.detail === 'string' ? event.detail : 'Voice dictation failed. Record a new clip or type your text.', {code:typeof event.error === 'string' ? event.error : 'DICTATION_FAILED',status:res.status})
    }
  }
  while (true) {
    const {value, done} = await reader.read()
    pending += decoder.decode(value || new Uint8Array(), {stream:!done})
    const lines = pending.split('\n')
    pending = lines.pop() || ''
    for (const line of lines) readEvent(line)
    if (done) break
  }
  readEvent(pending)
  if (!completed) throw new ApiError('The transcript stream ended early. Record a new clip or type your text.', {code:'DICTATION_FAILED',status:res.status})
  if (!transcript) throw new ApiError('No speech was recognized. Record a new clip or type your text.', {code:'DICTATION_EMPTY',status:res.status})
  return transcript
}

// ---------------------------------------------------------------- shared types

export interface Person { id: string; name: string; displayName: string; email: string; unitId?: string }

export interface Settings {
  schemaVersion: number
  displayName: string
  eosActive: boolean
  fiscalYearStartMonth: number
  weekEndsOn: number
  meetingDay: number
  scorecardCadences: string[]
  rev: number
}

/**
 * One of the caller's TEAMS (ticket #269). The type keeps its old name because
 * a company team's id is still its Facility id, and every screen that took a
 * company takes a team unchanged.
 */
export interface CompanyBrief {
  id: string
  name: string
  /** 'company' = a company's own leadership team; 'custom' = a team an admin made. */
  kind?: 'company' | 'custom'
  /** The company whose record holds this team's data. */
  homeId?: string
  homeName?: string
  unitId: string
  settings: Settings
  periods: { week: string; month: string; quarter: string; year: string }
}

export interface Me { id: string; userId: string; name: string; email: string; unitId: string; isSuper: boolean; fullAccess?: boolean; isAdmin?: boolean; isTeamAdmin?: boolean; canConfigureTeams?: boolean }

export interface Bootstrap {
  branding?:{logo:string;rev:number}
  memberProfiles?:Record<string,import('../../platform/memberProfile').MemberProfile>
  capabilities?: {meetingWorkflow?:number;milestoneWorkflow?:number;scorecardEditing?:number;issueTeamMapping?:number;itemTeamMapping?:number;liveMeetings?:number;memberProfiles?:number;companyModules?:number;notifyTest?:number;manualItemArchive?:number}
  me: Me
  companies: CompanyBrief[]
  /** Roster of the default company. Prefer `teams[companyId]`. */
  team: Person[]
  /** Per team: its members. */
  teams?: Record<string, Person[]>
  multiCompany: boolean
}

export type CellStatus = 'green' | 'red' | 'empty' | 'none'

export interface Goal { op: string; target: number | null; target2: number | null }

export interface Cell {
  scorePeriodKey?: string
  periodKey: string
  value: number | null
  status: CellStatus
  goal: Goal
  enteredBy: string
  at: string
}

export interface Measurable {
  tags?: import('../../platform/scorecardModel').MeasurableTag[]
  sourceUrl?: string
  assignedTeamIds?: string[]
  assignedMeetingIds?: string[]
  sourceTeamId?: string
  sourceTeamName?: string
  readOnly?: boolean
  groupOrder?: number
  id: string
  cadence: string
  ownerId: string
  ownerName: string
  active: boolean
  archivedAt: string | null
  title: string
  group: string
  valueType: string
  goal: Goal
  displayOrder: number
  rev: number
  cells: Cell[]
  redStreak?: number
  greenStreak?: number
  escalate: boolean
  companyName?: string
}

export interface Scorecard {
  cadence: string
  periods: string[]
  currentPeriod: string
  canCreateMeasurable?: boolean
  sectionLayout?: {teamId:string; rev:number; sections:string[]; canManage:boolean}
  rows: Measurable[]
}

export interface Milestone {
  status?: 'not_started' | 'in_progress' | 'blocked' | 'complete'
  id: string
  title: string
  dueDate: string
  ownerId: string
  ownerName?: string
  done: boolean
  completedAt: string | null
}

export interface RockNote { id: string; at: string; byId: string; byName: string; body: string }

export interface Rock {
  assignedTeamIds?: string[]
  displayQuarterKey?: string
  meetingSource?: MeetingSource
  sharedFrom?: MeetingDisclosure
  sharedTeamIds?: string[]

  id: string
  quarterKey: string
  ownerId: string
  ownerName: string
  status: 'on_track' | 'off_track' | 'done'
  companyRock: boolean
  dueDate: string | null
  archivedAt: string | null
  title: string
  description: string
  milestones: Milestone[]
  notes: RockNote[]
  carriedFrom?: string
  completedAt: string | null
  rev: number
  /** Raised into the parent unit's roll-up view. Visibility only — grants nothing. */
  rollUp: boolean
  /** Which company the rock actually lives on. Present on every row. */
  companyId?: string
  /** True when the row came from a team other than the selected one. */
  foreign?: boolean
  companyName?: string
  teamKind?: 'company' | 'custom'
  /** Rolled up from a custom team you aren't on: shown, never editable here. */
  readOnly?: boolean
  canArchive?: boolean
}

export interface Origin { kind: string; id: string; label: string }

export interface Issue {
  permanent?: boolean
  recurrence?: import('../../platform/itemRecurrence').ItemRecurrence | null
  sourceUrl?: string
  assignedTeamIds?: string[]
  meetingSource?: MeetingSource
  sharedFrom?: MeetingDisclosure
  sharedTeamIds?: string[]
  readOnly?: boolean
  ownerName?: string
  responsibleTeamId?: string
  responsibleTeamName?: string

  id: string
  /** Set when the item belongs to a private meeting. */
  meetingId?: string
  occurrenceDate?: string | null
  term: 'short' | 'long'
  status: 'open' | 'solved'
  priority: number | null
  createdDate: string | null
  archivedAt: string | null
  title: string
  description: string
  createdByName: string
  ownerId: string
  rank: number
  origin?: Origin
  solution: string | null
  solvedAt: string | null
  linkedTodoIds: string[]
  rev: number
}

export interface Todo {
  assignedTeamIds?: string[]
  companyId?: string
  recurrence?: import('../../platform/itemRecurrence').ItemRecurrence | null
  meetingSource?: MeetingSource
  sharedFrom?: MeetingDisclosure
  sharedTeamIds?: string[]
  readOnly?: boolean
  canEditDueDate?: boolean
  canSetStatus?: boolean

  id: string
  /** Set when the item belongs to a private meeting. */
  meetingId?: string
  occurrenceDate?: string | null
  ownerId: string
  ownerName: string
  assigneeIds?: string[]
  assigneeNames?: string[]
  status: 'open' | 'done'
  dueDate: string | null
  personal: boolean
  archivedAt: string | null
  title: string
  description: string
  createdByName: string
  completedAt: string | null
  origin?: Origin
  rev: number
  companyName?: string
  sourceCompanyId?: string
  sourceCompanyName?: string
  mappedToSelected?: boolean
}

export interface Headline {
  assignedTeamIds?: string[]
  details?: string
  permanent?: boolean
  recurrence?: import('../../platform/itemRecurrence').ItemRecurrence | null
  sourceUrl?: string
  sourceLabel?: string
  meetingSource?: MeetingSource
  sharedFrom?: MeetingDisclosure
  sharedTeamIds?: string[]
  readOnly?: boolean
  ownerName?: string
  ownerId?: string

  id: string
  /** Set when the item belongs to a private meeting. */
  meetingId?: string
  occurrenceDate?: string | null
  type: 'customer' | 'employee'
  readDate: string | null
  archivedAt: string | null
  body: string
  createdByName: string
  createdAt: string
  rev: number
  companyId?: string
  companyName?: string
  sourceCompanyId?: string
  sourceCompanyName?: string
  mappedToSelected?: boolean
}

export type ItemTeamAssignmentFields = { assignedTeamIds?: string[] }
export type SaveRockFields = Record<string, unknown> & ItemTeamAssignmentFields
export type SaveTodoFields = Record<string, unknown> & ItemTeamAssignmentFields
export type SaveHeadlineFields = Record<string, unknown> & ItemTeamAssignmentFields

export interface AgendaItem { key: string; label: string; minutes: number }

export interface L10 {
  company: CompanyBrief
  weekLabel: string
  lastWeekLabel: string
  quarterKey: string
  agenda: AgendaItem[]
  scorecard: Scorecard
  rocks: Rock[]
  headlines: Headline[]
  todos: { rows: Todo[]; completed: number; total: number; pct: number | null; target: number }
  issues: Issue[]
}

export interface My90 {
  me: Me
  todos: Todo[]
  rocks: Rock[]
  milestones: { rockId: string; rockTitle: string; companyName: string; milestone: Milestone }[]
  measurables: Measurable[]
}

// --------------------------------------------------------------- typed actions

export const bootstrap = (): Promise<Bootstrap> => get('bootstrap')

export const getMy90 = (): Promise<My90> => get('my90')
export const peekMy90 = (): My90 | undefined => peekRead<My90>('my90')

export const getScorecard = (companyId: string, cadence = 'weekly', periods = 13): Promise<Scorecard> =>
  get('scorecard', { companyId, cadence, periods })
export const peekScorecard = (companyId: string, cadence = 'weekly', periods = 13): Scorecard | undefined =>
  peekRead<Scorecard>('scorecard', { companyId, cadence, periods })

export const getMeetingScorecard = (meetingId:string, date:string, cadence='weekly', periods=13):Promise<Scorecard> =>
  get('meetingScorecard', { meetingId, date, cadence, periods })

export const saveMeasurable = (fields: Record<string, unknown>): Promise<Measurable> =>
  post('saveMeasurable', fields)

export const setScore = (measurableId: string, periodKey: string, value: number | null): Promise<Measurable> =>
  post('setScore', { measurableId, periodKey, value })

export const bulkSetScores = (
  entries: { measurableId: string; periodKey: string; value: number | null }[],
): Promise<{ written: number; rows: Measurable[] }> => post('bulkSetScores', { entries })

export const saveScorecardSections = (fields: {
  companyId:string; cadence:string; layoutRev:number; sections:string[]
  placements:import('../../platform/scorecardModel').ScorecardPlacement[]
  revisions:{id:string;rev:number}[]
}): Promise<Scorecard> => post('saveScorecardSections', fields)

export const archiveMeasurable = (id: string): Promise<unknown> => post('archiveMeasurable', { id })

/*
 * Rock scope — how far up the org tree a list reaches.
 *   own     the selected company only                       (everyone's default)
 *   rolled  the selected company + rocks raised from beneath it
 *   all     every company the caller resolves to
 * Scope can only narrow what the server's tenancy pin already returned, so an
 * operating-unit user gets the same single company whichever one they ask for.
 */
export type RockScope = 'own' | 'rolled' | 'all'

export interface RockScopeCounts { own: number; rolled: number; all: number; companies: number }

export const ALL_ROCK_QUARTERS = '*'

export const getRocks = (
  companyId: string, quarterKey?: string, includeArchived = false, scope: RockScope = 'own',
): Promise<{ quarterKey: string; scope: RockScope; rows: Rock[]; counts: RockScopeCounts }> =>
  get('rocks', { companyId, quarterKey, includeArchived, scope })
export const peekRocks = (
  companyId: string, quarterKey?: string, includeArchived = false, scope: RockScope = 'own',
): { quarterKey: string; scope: RockScope; rows: Rock[]; counts: RockScopeCounts } | undefined =>
  peekRead('rocks', { companyId, quarterKey, includeArchived, scope })

export const getRocksBoard = (
  companyId: string, quarterKey?: string, scope: RockScope = 'own',
): Promise<{ columns: { quarterKey: string; rows: Rock[] }[]; longTermIssues: Issue[]; scope: RockScope }> =>
  get('rocksBoard', { companyId, quarterKey, scope })

export const setRockRollUp = (id: string, rollUp: boolean, rev: number): Promise<Rock> =>
  post('setRockRollUp', { id, rollUp, rev })

export const saveRock = (fields: SaveRockFields): Promise<Rock> => post('saveRock', fields)

export const moveRockQuarter = (companyId: string, sourceTeamId: string, id: string, quarterKey: string, rev: number):
  Promise<Pick<Rock, 'id' | 'quarterKey' | 'displayQuarterKey' | 'rev'>> =>
  post('moveRockQuarter', { companyId, sourceTeamId, id, quarterKey, rev })

export const archiveRock = (companyId: string, id: string, rev: number): Promise<Rock> =>
  post('archiveRock', { companyId, id, rev })

export const setRockStatus = (id: string, status: string, rev: number): Promise<Rock> =>
  post('setRockStatus', { id, status, rev })

export const saveMilestone = (rockId: string, milestone: Partial<Milestone> & { remove?: boolean }, rev: number): Promise<Rock> =>
  post('saveMilestone', { rockId, milestone, rev })

export const addRockNote = (rockId: string, body: string): Promise<Rock> => post('addRockNote', { rockId, body })

export const carryForwardRocks = (rockIds: string[], toQuarter: string): Promise<{ toQuarter: string; created: Rock[] }> =>
  post('carryForwardRocks', { rockIds, toQuarter })

export const getIssues = (companyId: string, term?: string, status?: string): Promise<{ rows: Issue[] }> =>
  get('issues', { companyId, term, status })
export const peekIssues = (companyId: string, term?: string, status?: string): { rows: Issue[] } | undefined =>
  peekRead('issues', { companyId, term, status })

export const saveIssue = (fields: Record<string, unknown>): Promise<Issue> => post('saveIssue', fields)

export const rankIssues = (orderedIds: string[]): Promise<{ ranked: number }> => post('rankIssues', { orderedIds })

export const solveIssue = (id: string, solution: string, rev: number): Promise<Issue> =>
  post('solveIssue', { id, solution, rev })

export const archiveIssues = (ids: string[]): Promise<{ archived: number }> => post('archiveIssues', { ids })

export const dropToIssue = (fields: { companyId: string; meetingId?: string; occurrenceDate?: string; title: string; origin?: Origin; description?: string; term?: string; priority?: number }): Promise<Issue> =>
  post('dropToIssue', fields)

export const getTodos = (companyId: string, mine = false, status?: string, trackRecordRange:import('../../platform/todoTrackRecord').TrackRecordRange='3m',meetingReview=false): Promise<{ rows: Todo[]; trackRecord?:{asOf:string;rows:import('../../platform/todoTrackRecord').TrackRecordRow[]} }> =>
  get('todos', { companyId, mine, status, trackRecordRange,meetingReview })
export const peekTodos = (companyId: string, mine = false, status?: string, trackRecordRange:import('../../platform/todoTrackRecord').TrackRecordRange='3m',meetingReview=false): { rows: Todo[]; trackRecord?:{asOf:string;rows:import('../../platform/todoTrackRecord').TrackRecordRow[]} } | undefined =>
  peekRead('todos', { companyId, mine, status, trackRecordRange, meetingReview })

export const saveTodo = (fields: SaveTodoFields): Promise<Todo> => post('saveTodo', fields)

export const setTodoDueDate = (fields: { companyId: string; id: string; rev: number; dueDate: string }): Promise<Pick<Todo, 'dueDate' | 'rev'>> =>
  post('setTodoDueDate', fields)

export const setTodoStatus = (id: string, status: Todo['status'], rev: number, companyId?: string): Promise<Pick<Todo, 'id' | 'status' | 'completedAt' | 'rev'>> =>
  post('setTodoStatus', { id, status, rev, companyId })

function isMissingAction(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false
  if (error.code === 'NOT_FOUND' || error.code === 'NOT_PUBLISHED' || error.status === 404) return true
  return /unknown action|no such action|not (found|published)|unsupported|completeTodo/i.test(`${error.code} ${error.message}`)
}

/**
 * Completes a todo. Recurring todos archive the current instance and create the
 * next open todo with the next due date (platform/itemRecurrence.ts). Prefers the
 * Traction `completeTodo` action; falls back to setTodoStatus + saveTodo when unpublished.
 */
export async function completeTodo(todo: Todo, companyId: string): Promise<{completed: Todo; next: Todo | null}> {
  if (todo.readOnly || !todo.recurrence) {
    const status = await setTodoStatus(todo.id, 'done', todo.rev, companyId)
    return {completed: {...todo, ...status}, next: null}
  }
  try {
    const data = await post('completeTodo', {id: todo.id, rev: todo.rev, companyId})
    return {completed: data.completed || data, next: data.next ?? null}
  } catch (error) {
    if (!isMissingAction(error)) throw error
  }

  const status = await setTodoStatus(todo.id, 'done', todo.rev, companyId)
  const completed = {...todo, ...status}

  const plan = planRecurringCompletion('todo', todo.recurrence, todo.dueDate, todayIso())
  let archived = completed
  try {
    archived = await saveTodo({
      companyId: companyId || todo.companyId,
      id: completed.id,
      rev: completed.rev,
      title: todo.title,
      description: todo.description,
      ownerId: todo.ownerId,
      ownerName: todo.ownerName,
      assigneeIds: todoAssigneeIds(todo),
      dueDate: todo.dueDate,
      personal: todo.personal,
      recurrence: todo.recurrence,
      status: 'done',
      archivedAt: todayIso(),
    })
  } catch {
    /* Endpoint may reject archivedAt until completeTodo ships; status is already done. */
  }

  if (!plan?.nextDueDate) return {completed: archived, next: null}
  const next = await saveTodo({
    companyId: companyId || todo.companyId,
    title: todo.title,
    description: todo.description,
    ownerId: todo.ownerId,
    ownerName: todo.ownerName,
    assigneeIds: todoAssigneeIds(todo),
    dueDate: plan.nextDueDate,
    personal: todo.personal,
    recurrence: plan.recurrence,
    status: 'open',
    meetingId: todo.meetingId,
    occurrenceDate: todo.occurrenceDate,
  })
  return {completed: archived, next}
}

/** Mark done (with recurrence archive+spawn) or reopen. */
export async function toggleTodoCompletion(todo: Todo, companyId: string): Promise<{todo: Todo; next: Todo | null}> {
  if (todo.status === 'done') {
    const reopened = await setTodoStatus(todo.id, 'open', todo.rev, companyId)
    return {todo: {...todo, ...reopened}, next: null}
  }
  const {completed, next} = await completeTodo(todo, companyId)
  return {todo: completed, next}
}

export const createLinkedTodo = (fields: { issueId: string; companyId?: string; title: string; ownerId?: string; ownerName?: string; assigneeIds?: string[]; dueDate?: string }): Promise<{ todo: Todo; issue: Issue }> =>
  post('createLinkedTodo', fields)

export const getHeadlines = (companyId: string, unreadOnly = false): Promise<{ rows: Headline[] }> =>
  get('headlines', { companyId, unreadOnly })
export const peekHeadlines = (companyId: string, unreadOnly = false): { rows: Headline[] } | undefined =>
  peekRead('headlines', { companyId, unreadOnly })

export const getHeadlineCascadeTeams=():Promise<{rows:{id:string;name:string}[]} >=>get('headlineCascadeTeams')
export const cascadeHeadline=(id:string,targetTeamId:string):Promise<Headline>=>post('cascadeHeadline',{id,targetTeamId})

export const saveHeadline = (fields: SaveHeadlineFields): Promise<Headline> => post('saveHeadline', fields)

export const markHeadlineRead = (ids: string[], unread = false): Promise<{ marked: number }> =>
  post('markHeadlineRead', { ids, unread })

export const getL10 = (companyId: string): Promise<L10> => get('l10', { companyId })

/** Admins only — everyone else gets NOT_FOUND. */
export const saveSettings = (fields: Record<string, unknown>): Promise<Settings> => post('saveSettings', fields)

// ------------------------------------------------------------- admin (#269)
// Every admin action answers NOT_FOUND unless the caller is an EOS admin.

export interface AdminTeam {
  adminIds?: string[]
  id: string
  kind: 'company' | 'custom'
  name: string
  homeId: string
  homeName: string
  memberCount: number
  canRemoveMembers?: boolean
  archivedAt: string | null
  eosActive: boolean
  settings: Settings
  /** Guards membership and a custom team's definition. */
  rev: number
  /** Guards a company team's settings. */
  settingsRev: number
}

export interface AdminMember { id: string; name: string; email: string; former: boolean }

export interface AdminPerson { id: string; name: string; email: string; former: boolean; isAdmin: boolean; teamIds: string[] }

export interface AuditRow {
  at: string
  action: string
  actorId: string
  actorName: string
  teamId: string
  teamName: string
  personId: string
  personName: string
  detail: any
}

export const adminOverview = (): Promise<{ teams: AdminTeam[]; companies: { id: string; name: string }[]; admins: { id: string; name: string }[]; reach: string; defaultCompanyId?: string }> =>
  get('adminOverview')

export const adminTeam = (teamId: string): Promise<{ team: AdminTeam; members: AdminMember[] }> =>
  get('adminTeam', { companyId: teamId })

export const adminSaveTeam = (fields: Record<string, unknown>): Promise<{ team: AdminTeam; canManageMembership?: boolean; joinedTeam?: boolean }> => post('adminSaveTeam', fields)

export type MemberPermissionsReply =
  | {available:false;reason:string}
  | {available:true;permissions:import('../../platform/memberPermissions').MemberPermissions;scopes:import('../../platform/memberPermissions').PermissionScopes;ownUnitId:string;directoryAvailable:boolean}

export const getMemberPermissions = (personId:string):Promise<MemberPermissionsReply> =>
  get('adminMemberPermissions',{personId})

export const saveMemberPermissions = (personId:string,permissions:import('../../platform/memberPermissions').MemberPermissions):Promise<MemberPermissionsReply> =>
  post('adminSaveMemberPermissions',{personId,permissions})

export const adminSetMembership = (teamId: string, personId: string, member: boolean, rev: number): Promise<{ team: AdminTeam }> =>
  post('adminSetMembership', { companyId: teamId, personId, member, rev })

export const adminPeople = (q = '', teamId?:string): Promise<{ rows: AdminPerson[] }> => get('adminPeople', { q,companyId:teamId })
export const adminSetTeamAdmin=(teamId:string,personId:string,enabled:boolean,rev:number):Promise<{team:AdminTeam}>=>post('adminSetTeamAdmin',{companyId:teamId,personId,enabled,rev})

export const adminAudit = (filters: { teamId?: string; personId?: string } = {}): Promise<{ rows: AuditRow[]; more: boolean }> =>
  get('adminAudit', { companyId: filters.teamId, personId: filters.personId })

/** Only people with access to the company — an owner must be able to see what they own. */
export const searchStaff = (q: string, companyId?: string): Promise<{ rows: Person[] }> => get('searchStaff', { q, companyId })

// ---------------------------------------------------------- private meetings

/*
 * A meeting is visible to its attendees only, like a Google Calendar invite:
 * the series list sees every date; someone added to one date sees that date.
 * The server decides all of it — this file only carries the answers.
 */

export type MeetingFreq = 'none' | 'weekly' | 'biweekly' | 'monthly'

export interface Recurrence { freq: MeetingFreq; start: string; startTime?: string; until: string }

export interface PersonRef { id: string; name: string }

export interface Meeting {
  meetingTypeId?:string
  meetingTypeName?:string
  id: string
  companyId: string
  companyName: string
  kind: string
  title: string
  attendees: PersonRef[]
  recurrence: Recurrence
  nextDate: string | null
  archivedAt: string | null
  /** Series attendees may edit; someone added to one date may not. */
  canEdit: boolean
  rev: number
}

export interface Occurrence { date: string; cancelled: boolean; attendees: PersonRef[]; changed: boolean }

export interface MeetingCheckIn {
  id: string
  meetingId: string
  occurrenceDate: string
  ownerId: string
  ownerName: string
  head: number | null
  heart: number | null
  hands: number | null
  note: string
  updatedAt: string
  rev: number
}

export type MeetingPersonStatus = 'red' | 'yellow' | 'green'

export interface MeetingPersonReview {
  id: string
  meetingId: string
  occurrenceDate: string
  ownerId: string
  ownerName: string
  personName: string
  status: MeetingPersonStatus
  note: string
  updatedAt: string
  archivedAt?: string
  rev: number
}

export interface MeetingOccurrence {
  meeting: Meeting
  date: string
  cancelled: boolean
  attendees: PersonRef[]
  issues: Issue[]
  todos: Todo[]
  headlines: Headline[]
  checkIns?: MeetingCheckIn[]
  peopleReviews?: MeetingPersonReview[]
  agenda?: import('../../platform/liveSessionModel').LiveSection[]
  workGuides?: import('../../platform/workGuide').MeetingWorkGuide[]
}

export const getMeetings = (companyId: string, includeArchived = false): Promise<{ rows: Meeting[] }> =>
  get('meetings', { companyId, includeArchived })

export const getMeeting = (id: string, from?: string, to?: string): Promise<{ meeting: Meeting; occurrences: Occurrence[]; roster: Person[] }> =>
  get('meeting', { id, from, to })

export const getMeetingOccurrence = (id: string, date: string): Promise<MeetingOccurrence> =>
  get('meetingOccurrence', { id, date })

export const getMeetingCheckIns = (id: string, date: string): Promise<MeetingCheckIn[]> =>
  get('meetingCheckIns', { id, date }).then(result => result.checkIns)

export const getMeetingPeopleReviews = (id: string, date: string): Promise<MeetingPersonReview[]> =>
  get('meetingPeopleReviews', { id, date }).then(result => result.peopleReviews)

export async function getMeetingPeopleReviewHistory(id: string, date: string, earlierDates: string[]): Promise<MeetingPersonReview[]> {
  const requests: Promise<{peopleReviews: MeetingPersonReview[]}>[] = []
  for (let i = 0; i < earlierDates.length; i += 16) {
    requests.push(get('meetingPeopleReviewHistory', {id, date, dates: earlierDates.slice(i, i + 16).join(',')}))
  }
  return (await Promise.all(requests)).flatMap(result => result.peopleReviews)
}

export const saveMeetingCheckIn = (fields: {
  companyId: string; meetingId: string; occurrenceDate: string; meetingDate?: string
  head: number | null; heart: number | null; hands: number | null; note: string; rev?: number
}): Promise<MeetingCheckIn> => post('saveMeetingCheckIn', fields)

export const saveMeetingPersonReview = (fields: {
  companyId: string; meetingId: string; occurrenceDate: string; id?: string
  personName: string; status: MeetingPersonStatus; note: string; rev?: number
}): Promise<MeetingPersonReview> => post('saveMeetingPersonReview', fields)

export const archiveMeetingPersonReview = (fields: {
  companyId: string; meetingId: string; occurrenceDate: string; id: string; rev: number
}): Promise<MeetingPersonReview> => post('archiveMeetingPersonReview', fields)

export const saveMeeting = (fields: {
  id?: string; companyId?: string; meetingTypeId?:string; title: string; attendeeIds: string[]; recurrence: Recurrence; rev?: number; startNow?: boolean
}): Promise<Meeting> => post('saveMeeting', fields)

export const setOccurrenceAttendees = (fields: {
  id: string; date: string; add: string[]; remove: string[]; cancelled?: boolean; rev: number
}): Promise<Meeting> => post('setOccurrenceAttendees', fields)

export const archiveMeeting = (id: string, restore = false): Promise<Meeting> => post('archiveMeeting', { id, restore })

// ------------------------------------------------------------- sign in / out

/*
 * In-app sign-in, ported from ec-crm-gitsite. BlueStep login is a same-origin
 * FORM post to the tenant login handler (no CSRF token is required), which
 * flips this host's session cookie to signed-in. Success is confirmed by
 * calling bootstrap again, never by parsing the login page's HTML.
 * The password only ever goes to this same-origin BlueStep host.
 */
const LOGIN_URL = '/shared/login/login.jsp'

function loginFields(username: string, password: string): Record<string, string> {
  return {
    _postEvent: 'commit',
    _postFormClass: 'myassn.user.UserLoginWebView',
    step: 'two', // != "one": log in now, skipping the step-one round-trip
    myUserName: username,
    myPassword: password,
    rememberMe: 'false',
  }
}

export type LoginResult =
  | { ok: true; data: Bootstrap }
  | { ok: false; twoFactor?: boolean; noAccess?: boolean; error?: string }

export async function login(username: string, password: string): Promise<LoginResult> {
  clearReadCache()
  let res: Response
  try {
    res = await fetch(LOGIN_URL, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(loginFields(username, password)).toString(),
    })
  } catch {
    return { ok: false, error: 'Could not reach the sign-in service. Check your connection and try again.' }
  }
  // Global users on an untrusted device are sent to email 2FA.
  if (res.redirected && /\/oauth2\/v1\/login\/verify/.test(res.url)) return { ok: false, twoFactor: true }
  try {
    return { ok: true, data: await bootstrap() }
  } catch (e) {
    if (e instanceof ApiError && e.noAccess) return { ok: false, noAccess: true }
    if (e instanceof ApiError && !e.needsLogin) return { ok: false, error: e.message }
    return { ok: false, error: 'The username or password you entered is invalid.' }
  }
}

/*
 * Email 2FA can't finish inside a fetch, so hand the same credentials to the
 * platform as a full-page post; it shows its code page, then returns to `dest`.
 */
export function nativeLoginSubmit(username: string, password: string, dest: string): void {
  const f = document.createElement('form')
  f.method = 'POST'
  f.action = LOGIN_URL + '?desturl=' + encodeURIComponent(dest)
  f.style.display = 'none'
  for (const [n, v] of Object.entries(loginFields(username, password))) {
    const i = document.createElement('input')
    i.type = 'hidden'; i.name = n; i.value = v
    f.appendChild(i)
  }
  document.body.appendChild(f)
  f.submit()
}

/** Ends the BlueStep session; the caller then shows the sign-in form again. */
export async function logout(): Promise<void> {
  clearReadCache()
  try { await fetch('/shared/login/logout.jsp', { credentials: 'include', cache: 'no-store' }) } catch { /* drop to the form anyway */ }
}

/** Start the reads the first screen will need, before React finishes mounting. */
export function prefetchStartupReads(pathname = typeof location === 'undefined' ? '' : location.pathname): void {
  void bootstrap().catch(() => {})
  if (pathname === '/' || pathname === '') void getMy90().catch(() => {})
  // A remembered team lets the current tool's read start beside bootstrap.
  // The page still keys its own request to the team bootstrap actually selects.
  try {
    const companyId = localStorage.getItem('hw-eos-company') || ''
    if (companyId) prefetchRouteReads(pathname, companyId)
  } catch { /* private mode */ }
}

/** Warm the list a sidebar click is about to open. Failures stay silent. */
export function prefetchRouteReads(path: string, companyId: string): void {
  if (!companyId) return
  const run = (request: Promise<unknown>) => { void request.catch(() => {}) }
  if (path === '/') run(getMy90())
  else if (path.startsWith('/scorecard')) run(getScorecard(companyId))
  else if (path.startsWith('/rocks')) run(getRocks(companyId, ALL_ROCK_QUARTERS))
  else if (path.startsWith('/issues')) run(getIssues(companyId, 'short', 'open'))
  else if (path.startsWith('/todos')) run(getTodos(companyId, false, 'open', '3m'))
  else if (path.startsWith('/headlines')) run(getHeadlines(companyId, false))
}

// Live meeting workflows require the paired endpoint update. Older endpoints
// remain readable; the UI does not substitute local-only writes.
export interface MeetingSource { sessionId:string;meetingId:string;date:string;sectionId:string;sectionLabel:string }
export interface MeetingDisclosure { kind:string;id:string;companyId:string }
export const getMeetingWorkspace=(fields:{companyId:string;meetingId?:string;date:string}):Promise<import('./meetings/model').Workspace>=>get('meetingWorkspace',fields)
export const commandMeetingWorkspace=(fields:Record<string,unknown>):Promise<import('./meetings/model').Workspace>=>post('commandMeetingWorkspace',fields)
export const captureMeetingItem=(fields:Record<string,unknown>):Promise<import('./meetings/model').Workspace>=>post('captureMeetingItem',fields)
export const editMeetingItem=(fields:Record<string,unknown>):Promise<import('./meetings/model').Workspace>=>post('editMeetingItem',fields)

export const getLiveSessions = (scope:{companyId:string;meetingId?:string;date?:string}):Promise<{teamBusy?:boolean;serverNow:number;sessions:import('../../platform/liveSessionModel').LiveSessionView[]}> => get('liveSessions',scope)
export const liveSessionAction = (fields:Record<string,unknown>):Promise<import('../../platform/liveSessionModel').LiveSessionView> => post('liveSessionAction',fields)

export const getMeetingTypes=(companyId:string):Promise<import('../../platform/meetingTypes').MeetingTypeCatalog>=>get('meetingTypes',{companyId})
export interface MeetingPreviewReply {
  name: string
  scope: 'team' | 'private'
  sections: import('../../platform/liveSessionModel').LiveSection[]
  occurrence?: {id:string; date:string}
}
export const getMeetingPreview=(companyId:string,meetingTypeId:string):Promise<MeetingPreviewReply>=>
  get('meetingPreview',{companyId,meetingTypeId})
export const adminMeetingTypes=(teamId:string):Promise<import('../../platform/meetingTypes').MeetingTypeCatalog>=>get('adminMeetingTypes',{teamId})
export const adminSaveMeetingTypes=(teamId:string,catalog:import('../../platform/meetingTypes').MeetingTypeCatalog):Promise<import('../../platform/meetingTypes').MeetingTypeCatalog>=>post('adminSaveMeetingTypes',{teamId,...catalog})
export interface OrganizationMeetingTemplatesReply {rev:number;templateRev:number;types:import('../../platform/meetingTypes').MeetingType[];defaults:import('../../platform/meetingTypes').MeetingTemplateAssignments}
export const organizationMeetingTemplates=():Promise<OrganizationMeetingTemplatesReply>=>get('organizationMeetingTemplates',{})
export const saveOrganizationMeetingTemplates=(settings:OrganizationMeetingTemplatesReply):Promise<OrganizationMeetingTemplatesReply>=>post('saveOrganizationMeetingTemplates',{...settings})

export interface LiveMeetingListing {companyId:string;companyName:string;sessionId:string;title:string;meetingId:string;date:string;joined:boolean}
export const getLiveMeetingDirectory=():Promise<{rows:LiveMeetingListing[]}>=>get('liveMeetingDirectory',{})

export interface MemberProfileReply {personId:string;fullName:string;profile:import('../../platform/memberProfile').MemberProfile}

export interface NotificationChannels {email:boolean;text:boolean}
export interface DueReminder extends NotificationChannels {id:string;when:'before'|'on'|'after';days:number}
export interface NotificationPreferences {phone:string;assignment:NotificationChannels;reminders:DueReminder[];rev:number;updatedAt:string}
export const getMyNotificationPreferences=():Promise<NotificationPreferences>=>get('myNotificationPreferences')
export const saveMyNotificationPreferences=(preferences:Omit<NotificationPreferences,'rev'|'updatedAt'>,rev:number):Promise<NotificationPreferences>=>post('saveMyNotificationPreferences',{preferences,rev})
export const getMemberProfile=(personId?:string):Promise<MemberProfileReply>=>get(personId?'adminMemberProfile':'myProfile',personId?{personId}:{})
export const getMemberWorkGuide=(personId:string):Promise<{guide:import('../../platform/workGuide').WorkGuide}>=>
  get('memberWorkGuide',{personId})
export const saveMemberProfile=(profile:Omit<MemberProfileReply['profile'],'updatedAt'>,personId?:string):Promise<MemberProfileReply>=>post(personId?'adminSaveMemberProfile':'saveMyProfile',{...profile,...(personId?{personId}:{})})


// Additive foundation. Domain pages remain gated until their own task is complete.
export interface ModuleScopeReply {companies:{id:string;name:string}[];teams:{id:string;name:string;companyId:string}[];scope:import('../../platform/companyModules').ModuleEntity|null}
export const getModuleScopes=(scopeCompanyId?:string):Promise<ModuleScopeReply>=>get('moduleScopes',scopeCompanyId?{scopeCompanyId}:{})
export const saveModuleScope=(scopeCompanyId:string,visibility:import('../../platform/companyModules').ModuleVisibility,rev:number):Promise<import('../../platform/companyModules').ModuleEntity>=>post('saveModuleScope',{scopeCompanyId,visibility,rev})
export const listModuleRecords=(scopeCompanyId:string,kind:import('../../platform/companyModules').ModuleKind,includeArchived=false):Promise<{records:import('../../platform/companyModules').ModuleEntity[]}>=>get('moduleList',{scopeCompanyId,kind,includeArchived})
export const getModuleHistory=(scopeCompanyId:string,kind:import('../../platform/companyModules').ModuleKind,id:string):Promise<{records:import('../../platform/companyModules').ModuleEntity[]}>=>get('moduleHistory',{scopeCompanyId,kind,id})
export const saveModuleRecord=(record:{scopeCompanyId:string;kind:import('../../platform/companyModules').ModuleKind;id:string;data:Record<string,unknown>;rev:number;archived?:boolean}):Promise<import('../../platform/companyModules').ModuleEntity>=>post('saveModuleRecord',record)
export const restoreModuleRecord=(record:{scopeCompanyId:string;kind:import('../../platform/companyModules').ModuleKind;id:string;historyId:string;rev:number}):Promise<import('../../platform/companyModules').ModuleEntity>=>post('restoreModuleRecord',record)

export const getToolBranding=():Promise<{logo:string;rev:number}>=>post('toolBranding',{})
export const saveToolBranding=(logo:string,rev:number):Promise<{logo:string;rev:number}>=>post('saveToolBranding',{logo,rev})

export interface ModuleContext {companies:{id:string;name:string}[];teams:{id:string;name:string}[];people:Person[];allowed:boolean;canEdit:boolean;companyName:string;currentQuarter?:string}
export const getModuleContext=(module:import('../../platform/companyModules').ModuleName,scopeCompanyId:string):Promise<ModuleContext>=>get('moduleContext',{module,scopeCompanyId})
export const resolveModuleLink=(reference:import('../../platform/companyModules').CanonicalReference):Promise<{reference:import('../../platform/companyModules').CanonicalReference}>=>post('resolveModuleLink',{reference})

export interface DirectorySourceReply {people:import('../../platform/peopleDirectory').DirectoryPerson[];contactsVerified:boolean;phone:null;companyMappingVerified:boolean;deactivationAuthority:boolean}
export const getDirectoryPeople=():Promise<DirectorySourceReply>=>get('directoryPeopleSource',{})

export const saveAccountabilitySeat=(record:{scopeCompanyId:string;id:string;data:import('../../platform/accountability').SeatData;rev:number;occupantId:string;effectiveDate:string}):Promise<import('../../platform/companyModules').ModuleEntity>=>post('saveModuleRecord',{...record,kind:'tenk_seat'})

export interface DirectoryPersonWork {seats:{id:string;title:string;companyId:string}[];rocks:{id:string;title:string;teamId:string}[];todos:{id:string;title:string;teamId:string}[];measurables:{id:string;title:string;teamId:string}[]}
export const getDirectoryPersonWork=(personId:string):Promise<DirectoryPersonWork>=>get('directoryPersonWork',{personId})
export const getPeopleImportPreview=(scopeCompanyId:string,fields:import('../../platform/peopleImport').ImportField[]):Promise<import('../../platform/peopleImport').PeopleImportPreview>=>post('peopleImportPreview',{scopeCompanyId,fields})
export const applyPeopleImportPreview=(fields:import('../../platform/peopleImport').PeopleImportRequest&{scopeCompanyId:string}):Promise<{noOp:boolean;appliedCount:number;rev:number;unresolvedIds:string[]}>=>post('applyPeopleImport',{...fields})

export const getWorkDetail=(kind:string,id:string,teamId:string):Promise<{kind:string;teamId:string;teamName:string;item:Rock|Issue|Todo|Measurable}>=>get('workDetail',{kind,id,teamId})

export const sendMeetingPresence=(scope:{companyId:string;meetingId?:string;date?:string;sessionId:string}):Promise<unknown>=>post('liveSessionAction',{...scope,command:'presence'})

export const getMeetingNotes=(scope:{companyId:string;sessionId:string}):Promise<import('../../platform/meetingNotes').MeetingNotesView>=>get('meetingNotes',scope)
export const saveMeetingNotes=(fields:{companyId:string;sessionId:string;sectionId:string;text:string;parents:string[]}):Promise<import('../../platform/meetingNotes').MeetingNotesView>=>post('saveMeetingNotes',fields)

export const emailMeetingNotes=(fields:{companyId:string;sessionId:string;recipient:string;requestId:string}):Promise<import('../../platform/meetingNotes').MeetingNotesView>=>post('emailMeetingNotes',fields)
export const reviewMeetingHeadline=(id:string,complete:boolean):Promise<unknown>=>currentMeetingActivityScope()?post('reviewMeetingHeadline',{id,complete}):Promise.resolve(null)

export type {ArchiveSummary} from '../../platform/teamArchive'
export interface TeamArchivePage {items:import('../../platform/teamArchive').ArchiveSummary[];total:number;offset:number;limit:number;hasMore:boolean}
export interface TeamArchiveDetail {type:string;id:string;title:string;description:string;status:string;originalDate:string|null;archivedAt:string;sourceMeetingId:string|null;sourceActorId:string|null;ownerId:string;assigneeIds?:string[];rev:number;canRestore:boolean;linkUrl:string;milestones:(Pick<Milestone,'id'|'title'|'dueDate'|'done'> & Partial<Pick<Milestone,'ownerId'|'ownerName'>>)[]}
export const getTeamArchive=(companyId:string,filters:Partial<import('../../platform/teamArchive').ArchiveQuery>={}):Promise<TeamArchivePage>=>get('teamArchive',{companyId,...filters})
export const getTeamArchiveDetail=(companyId:string,type:string,id:string):Promise<TeamArchiveDetail>=>get('teamArchiveDetail',{companyId,type,id})
export const restoreArchivedItem=(companyId:string,type:string,id:string,rev:number):Promise<{type:string;id:string;teamId:string;rev:number;archivedAt:null;completionPreserved:true;warning:string|null}>=>post('restoreArchivedItem',{companyId,type,id,rev})
export const archiveWorkItem = (
  companyId: string, type: import('../../platform/teamArchive').ManualArchiveType, id: string, rev: number,
): Promise<{type: string; id: string; rev: number; archivedAt: string}> => post('archiveWorkItem', {companyId, type, id, rev})

// ------------------------------------------------- email and text testing (admin)
// Sending = saving an entry: an email is a System Notification History entry, a text is a
// Twilio Log entry; each form's post-save formula sends it. See platform/notifications.ts.

export type NotifyChannel = 'email' | 'text'
export interface NotifySend {
  /** The platform entry id. */
  id: string
  channel: NotifyChannel
  to: string
  subject: string
  message: string
  /** ISO timestamp the entry was saved. */
  at: string
  status: 'sent' | 'failed' | 'pending'
  detail: string
}

export async function notifyTestSend(input: {channel: NotifyChannel; to: string; subject?: string; message: string}): Promise<NotifySend> {
  const data = await post('notifyTestSend', input)
  return data.send as NotifySend
}

export async function notifyTestRecent(): Promise<NotifySend[]> {
  const data = await get('notifyTestRecent')
  return (data.sends || []) as NotifySend[]
}
