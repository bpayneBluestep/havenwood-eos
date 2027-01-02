// @vitest-environment jsdom
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import {MemoryRouter, Route, Routes} from 'react-router-dom'
import {afterEach, expect, it, vi} from 'vitest'
import {
  clearReadCache, getHeadlines, getL10, getLiveSessions, getMeeting, getMeetingOccurrence,
  getMeetingCheckIns, getMeetingPeopleReviews, getMeetingTypes, liveSessionAction, sendMeetingPresence,
} from '../api'
import type {CompanyBrief, Headline, Meeting} from '../api'
import MeetingPage from '../routes/Meeting'
import LiveMeetings from './LiveMeetings'
import type {LiveSessionView} from '../../../platform/liveSessionModel'
import {defaultMeetingTypes} from '../../../platform/meetingTypes'

vi.mock('../api', async importOriginal => ({
  ...await importOriginal<typeof import('../api')>(),
  getHeadlines: vi.fn(), getL10: vi.fn(), getLiveSessions: vi.fn(), getMeeting: vi.fn(),
  getMeetingOccurrence: vi.fn(), getMeetingPeopleReviews: vi.fn(), getMeetingTypes: vi.fn(),
  getMeetingCheckIns: vi.fn(), liveSessionAction:vi.fn(), sendMeetingPresence: vi.fn(),
}))
vi.mock('../state', () => ({useApp: () => ({
  me: {id: 'attendee', name: 'Test attendee'}, company: {...company, id: 'other-team'},
  liveMeetings: true, team: [], teams: {}, companies: [company], nameOf: () => '',
})}))
vi.mock('./MeetingNotes', () => ({default: () => null}))
vi.mock('./MeetingAttendees', () => ({default: () => null}))

const date = '2026-12-28'
const company: CompanyBrief = {
  id: 'meeting-team', name: 'Meeting Team', unitId: 'test',
  settings: {schemaVersion: 1, displayName: 'Meeting Team', eosActive: true, fiscalYearStartMonth: 1,
    weekEndsOn: 0, meetingDay: 1, scorecardCadences: ['weekly'], rev: 1},
  periods: {week: '2027-W01', month: '2026-12', quarter: '2026-Q4', year: '2026'},
}
const attendees = [{id: 'attendee', name: 'Test attendee'}]
const meeting: Meeting = {
  id: 'private-meeting', companyId: company.id, companyName: company.name, title: 'One-on-one',
  kind: 'meeting', meetingTypeId: 'one-on-one', attendees, recurrence: {freq: 'none', start: date, until: ''},
  nextDate: date, archivedAt: null, canEdit: true, rev: 1,
}

afterEach(() => {
  cleanup()
  clearReadCache()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('shows both guides before check-in and lets participants browse the agenda before starting',async()=>{
  const now=Date.now()
  const pair=[...attendees,{id:'manager',name:'Example manager'}]
  const section=(id:string,kind:string,label:string)=>({id,kind,label,minutes:5,spentMs:0})
  const agenda=[
    section('check','segue','Head / Heart / Hands'),
    section('heads','headlines','Headlines'),
    section('finish','conclude','Conclusion'),
  ]
  const occurrence={date,attendees:pair,cancelled:false,changed:false}
  const pairMeeting={...meeting,attendees:pair}
  const session:LiveSessionView={
    id:'started',companyId:company.id,meetingId:meeting.id,meetingTypeId:'one-on-one',
    date,title:meeting.title,hostId:'attendee',hostName:'Test attendee',joined:true,canControl:true,
    status:'running',startedAt:now,activeStartedAt:now,endedAt:null,activeIndex:0,rev:1,serverNow:now,
    sections:agenda,participants:[],
  }
  vi.mocked(getMeeting).mockResolvedValue({meeting:pairMeeting,occurrences:[occurrence],roster:[]})
  vi.mocked(getMeetingOccurrence).mockResolvedValue({
    meeting:pairMeeting,...occurrence,agenda,todos:[],issues:[],headlines:[],
    workGuides:[
      {personId:'manager',name:'Example manager',role:'manager',guide:{blindSpots:'Ask for more detail'}},
      {personId:'attendee',name:'Test attendee',role:'direct-report',guide:{purpose:'Coach new staff'}},
    ],
  })
  vi.mocked(getMeetingTypes).mockResolvedValue({rev:0,types:defaultMeetingTypes()})
  vi.mocked(getLiveSessions).mockResolvedValue({sessions:[],serverNow:now})
  vi.mocked(getMeetingCheckIns).mockResolvedValue([])
  vi.mocked(getMeetingPeopleReviews).mockResolvedValue([])
  vi.mocked(liveSessionAction).mockResolvedValue(session)
  vi.mocked(sendMeetingPresence).mockResolvedValue(undefined)
  render(<MemoryRouter initialEntries={[`/meetings/${meeting.id}?date=${date}`]}>
    <Routes><Route path="/meetings/:id" element={<MeetingPage/>}/></Routes>
  </MemoryRouter>)

  const preview=await screen.findByRole('region',{name:'Meeting agenda'})
  const guides=within(preview).getByRole('region',{name:'How to work with me'})
  const checkIn=within(preview).getByRole('region',{name:'Head, Heart, and Hands check-in'})
  expect(guides.compareDocumentPosition(checkIn)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(within(guides).getAllByRole('article').map(card=>card.querySelector('h4')?.textContent))
    .toEqual(['Test attendee','Example manager'])
  const expand=within(guides).getByRole('button',{name:'Expand guide for Example manager'})
  fireEvent.click(expand)
  expect(expand.getAttribute('aria-expanded')).toBe('true')
  expect(within(guides).getByText('Ask for more detail')).toBeTruthy()
  const steps=within(preview).getByRole('navigation',{name:'Preview meeting sections'})
  fireEvent.click(within(steps).getByRole('button',{name:'Headlines'}))
  expect(within(preview).getByRole('region',{name:'Permanent headlines'})).toBeTruthy()
  fireEvent.click(within(steps).getByRole('button',{name:'Conclusion'}))
  expect(within(preview).getByRole('heading',{name:'Rate this one-on-one'})).toBeTruthy()
  expect(within(preview).queryByRole('button',{name:'Save rating'})).toBeNull()
  expect(liveSessionAction).not.toHaveBeenCalled()
  expect(sendMeetingPresence).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button',{name:'Start a meeting'}))
  const live=await screen.findByRole('region',{name:'Live meetings'})
  await within(live).findByText('Coach new staff')
  expect(screen.queryByRole('region',{name:'Meeting agenda'})).toBeNull()
  expect(liveSessionAction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({command:'start',meetingId:meeting.id}))
})

it.each([
  {label: 'Tactical', privateMeeting: false, permanent: false},
  {label: 'one-on-one private', privateMeeting: true, permanent: false},
  {label: 'one-on-one permanent team', privateMeeting: true, permanent: true},
])('drops a $label headline with the correct team and meeting scope', async ({privateMeeting, permanent}) => {
  const now = Date.now()
  const session: LiveSessionView = {
    id: 'session', companyId: company.id, meetingId: privateMeeting ? meeting.id : '',
    meetingTypeId: privateMeeting ? 'one-on-one' : 'l10', date, title: privateMeeting ? meeting.title : 'Tactical',
    hostId: 'attendee', hostName: 'Test attendee', joined: true, canControl: true,
    status: 'running', startedAt: now, activeStartedAt: now, endedAt: null, activeIndex: 0, rev: 1, serverNow: now,
    sections: [{id: 'headlines', kind: 'headlines', label: 'Headlines', spentMs: 0, minutes: 5}], participants: [],
  }
  const headline: Headline = {
    id: 'test-headline', body: 'Sample headline', details: 'First line\nSecond line',
    createdAt: date, createdByName: 'Test attendee', readDate: null, archivedAt: null, type: 'employee', rev: 1,
    permanent, ...(privateMeeting && !permanent ? {meetingId: meeting.id, occurrenceDate: date} : {}),
  }
  const occurrence = {date, attendees, changed: false, cancelled: false}
  const scorecard = {cadence: 'weekly', currentPeriod: date, periods: [], rows: []}
  vi.mocked(getLiveSessions).mockResolvedValue({sessions: [session], serverNow: now})
  vi.mocked(getMeetingTypes).mockResolvedValue({types: [], rev: 1})
  vi.mocked(sendMeetingPresence).mockResolvedValue(undefined)
  vi.mocked(getHeadlines).mockResolvedValue({rows: [headline]})
  vi.mocked(getMeetingPeopleReviews).mockResolvedValue([])
  vi.mocked(getL10).mockResolvedValue({
    company, weekLabel: date, lastWeekLabel: '', quarterKey: company.periods.quarter, scorecard,
    agenda: ['Check-In', 'Scorecard', 'Rock Review', 'Headlines', 'Action Items', 'Issues', 'Conclusion']
      .map(label => ({key: label, label, minutes: 5})),
    rocks: [], headlines: [headline], todos: {rows: [], completed: 0, total: 0, pct: null, target: 0.9}, issues: [],
  })
  vi.mocked(getMeeting).mockResolvedValue({meeting, occurrences: [occurrence], roster: []})
  vi.mocked(getMeetingOccurrence).mockResolvedValue({
    meeting, ...occurrence, issues: [], todos: [],
    headlines: [headline, {...headline, id: 'shared-headline', body: 'Read-only headline', readOnly: true}],
  })
  const request = vi.fn(async (_url: string, init?: RequestInit) =>
    Response.json({ok: true, data: init?.method === 'POST' ? {id: 'saved-issue'} : {rows: []}}),
  )
  vi.stubGlobal('fetch', request)

  if (privateMeeting) {
    render(<MemoryRouter initialEntries={[`/meetings/${meeting.id}?date=${date}&session=${session.id}`]}>
      <Routes><Route path="/meetings/:id" element={<MeetingPage/>}/></Routes>
    </MemoryRouter>)
  } else {
    render(<MemoryRouter><LiveMeetings companyId={company.id} requestedSessionId={session.id}/></MemoryRouter>)
  }

  fireEvent.click(await screen.findByRole('button', {name: 'Drop to Issues'}))
  const dialog = within(screen.getByRole('dialog', {name: 'Drop to Issues'}))
  fireEvent.change(dialog.getByRole('textbox', {name: /Context/}), {target: {value: 'Extra context'}})
  fireEvent.click(dialog.getByRole('button', {name: 'Add to Issues'}))
  await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Drop to Issues'})).toBeNull())

  const writes = request.mock.calls.filter(([, init]) => init?.method === 'POST')
  expect(writes).toHaveLength(1)
  const [url, init] = writes[0]
  expect(url).toBe('/b/traction')
  expect(JSON.parse(String(init?.body))).toEqual({
    action: 'dropToIssue', companyId: company.id, liveCompanyId: company.id, liveSessionId: session.id,
    origin: {kind: 'headline', id: headline.id, label: headline.body},
    title: headline.body, description: 'Extra context', term: 'short', priority: 3,
    ...(privateMeeting ? {meetingId: meeting.id, occurrenceDate: date} : {}),
  })
  if (privateMeeting) expect(getMeetingOccurrence).toHaveBeenCalledTimes(2)
})
