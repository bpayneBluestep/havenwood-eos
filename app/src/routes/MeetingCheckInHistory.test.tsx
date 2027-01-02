// @vitest-environment jsdom
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react'
import {MemoryRouter, Route, Routes} from 'react-router-dom'
import type {ReactNode} from 'react'
import {afterEach, expect, it, vi} from 'vitest'
import {getMeeting, getMeetingCheckIns, getMeetingOccurrence, getMeetings} from '../api'
import type {Meeting as MeetingRecord, MeetingCheckIn} from '../api'
import Meeting from './Meeting'

vi.mock('../api', async importOriginal => ({
  ...await importOriginal<typeof import('../api')>(),
  getMeeting: vi.fn(), getMeetingCheckIns: vi.fn(), getMeetingOccurrence: vi.fn(), getMeetings: vi.fn(),
}))
vi.mock('../state', () => ({useApp: () => ({me: {id: 'josh'}})}))
vi.mock('../meetings/LiveMeetings', () => ({
  default: ({renderPrivateSection}: {renderPrivateSection: (section: {kind: string; label: string}) => ReactNode}) =>
    renderPrivateSection({kind: 'segue', label: 'Head / Heart / Hands'}),
}))

afterEach(cleanup)

it('shows earlier check-ins below current ones and keeps the current meeting form scoped to its own entries', async () => {
  const date = '2026-12-21'
  const previousDate = '2026-12-14'
  const attendees = [{id: 'charlie', name: 'Charlie'}, {id: 'josh', name: 'Josh'}]
  const current: MeetingRecord = {
    id: 'current', companyId: 'team', companyName: 'Team', title: 'One-on-one',
    kind: 'meeting', meetingTypeId: 'one-on-one', attendees,
    recurrence: {freq: 'none', start: date, until: ''}, nextDate: date, archivedAt: null, canEdit: true, rev: 1,
  }
  const charlie: MeetingCheckIn = {
    id: 'today', meetingId: current.id, occurrenceDate: date, ownerId: 'charlie', ownerName: 'Charlie',
    head: 5, heart: 5, hands: 5, note: 'Current check-in', updatedAt: date, rev: 1,
  }
  const occurrence = {date, attendees, cancelled: false, changed: false}
  vi.mocked(getMeeting).mockResolvedValue({meeting: current, occurrences: [occurrence], roster: []})
  vi.mocked(getMeetingOccurrence).mockResolvedValue({meeting: current, ...occurrence, checkIns: [charlie], issues: [], todos: [], headlines: []})
  vi.mocked(getMeetings).mockResolvedValue({rows: [{...current, id: 'earlier', recurrence: {...current.recurrence, start: previousDate}}]})
  vi.mocked(getMeetingCheckIns).mockImplementation(async id => id === current.id ? [charlie] : [
    {...charlie, id: 'past', meetingId: 'earlier', occurrenceDate: previousDate, note: 'Earlier check-in'},
    {...charlie, id: 'past-josh', meetingId: 'earlier', occurrenceDate: previousDate, ownerId: 'josh', ownerName: 'Josh', note: 'My earlier check-in'},
  ])

  render(<MemoryRouter initialEntries={[`/meetings/${current.id}?date=${date}`]}>
    <Routes><Route path="/meetings/:id" element={<Meeting/>}/></Routes>
  </MemoryRouter>)
  const section = await screen.findByRole('region', {name: 'Head, Heart, and Hands check-in'})
  await within(section).findByText('Earlier check-in')
  expect(within(section).getAllByRole('article').map(article => article.querySelector('p')?.textContent))
    .toEqual(['Current check-in', 'Earlier check-in', 'My earlier check-in'])
  fireEvent.change(within(section).getByLabelText('Check-in date'), {target: {value: previousDate}})
  expect((within(section).getByRole('combobox', {name: 'Head rating'}) as HTMLSelectElement).value).toBe('')
})

it('keeps the requested future occurrence when it is outside the standard date list',async()=>{
  const date='2099-04-06'
  const attendees=[{id:'josh',name:'Josh'}]
  const meeting:MeetingRecord={
    id:'future',companyId:'team',companyName:'Team',title:'One-on-one',kind:'meeting',
    meetingTypeId:'one-on-one',attendees,recurrence:{freq:'none',start:date,until:''},
    nextDate:date,archivedAt:null,canEdit:true,rev:1,
  }
  const occurrence={date,attendees,cancelled:false,changed:false}
  vi.mocked(getMeeting).mockImplementation(async(_id,from)=>({
    meeting,occurrences:from===date?[occurrence]:[],roster:[],
  }))
  vi.mocked(getMeetingOccurrence).mockResolvedValue({meeting,...occurrence,checkIns:[],issues:[],todos:[],headlines:[]})
  vi.mocked(getMeetingCheckIns).mockResolvedValue([])
  render(<MemoryRouter initialEntries={[`/meetings/future?date=${date}`]}>
    <Routes><Route path="/meetings/:id" element={<Meeting/>}/></Routes>
  </MemoryRouter>)
  const option=await screen.findByRole('option',{name:/Apr 6/})
  expect((option as HTMLOptionElement).selected).toBe(true)
  expect(getMeeting).toHaveBeenCalledWith('future',date,date)
  expect(getMeetingOccurrence).toHaveBeenCalledWith('future',date)
})
