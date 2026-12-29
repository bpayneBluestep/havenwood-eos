// @vitest-environment jsdom
import {cleanup, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, it, vi} from 'vitest'
import type {MeetingOccurrence, MeetingPersonReview, Occurrence} from '../api'
import {getMeetingPeopleReviewHistory, getMeetingPeopleReviews, saveMeetingPersonReview} from '../api'
import MeetingPeople from './MeetingPeople'

vi.mock('../state', () => ({useApp: () => ({me:{id:'host', name:'Host'}})}))
vi.mock('../api', async importOriginal => ({
  ...await importOriginal<typeof import('../api')>(),
  getMeetingPeopleReviewHistory: vi.fn(),
  getMeetingPeopleReviews: vi.fn(),
  saveMeetingPersonReview: vi.fn(),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('shows colors by date and saves a status in the selected meeting date only', async () => {
  const date = '2026-12-29'
  const earlier = '2026-12-22'
  const attendees = [{id:'host',name:'Host'},{id:'guest',name:'Guest'}]
  const occurrences: Occurrence[] = [
    {date:'2026-12-08',attendees:attendees.slice(1),cancelled:false,changed:true},
    {date:'2026-12-15',attendees,cancelled:true,changed:true},
    {date:earlier,attendees,cancelled:false,changed:false},
    {date,attendees,cancelled:false,changed:false},
    {date:'2027-01-05',attendees,cancelled:false,changed:false},
  ]
  const occurrence: MeetingOccurrence = {
    meeting:{id:'private-series',companyId:'team',companyName:'Team',title:'One-on-one',kind:'meeting',meetingTypeId:'one-on-one',
      attendees,recurrence:{freq:'weekly',start:earlier,until:''},nextDate:date,archivedAt:null,canEdit:true,rev:1},
    date,attendees,cancelled:false,issues:[],todos:[],headlines:[],peopleReviews:[],
  }
  const previous: MeetingPersonReview = {
    id:'previous',meetingId:occurrence.meeting.id,occurrenceDate:earlier,ownerId:'host',ownerName:'Host',
    personName:'Alex',status:'yellow',note:'Follow up next week.',updatedAt:earlier,rev:1,
  }
  vi.mocked(getMeetingPeopleReviews).mockResolvedValue([])
  vi.mocked(getMeetingPeopleReviewHistory).mockResolvedValue([previous, {
    ...previous,id:'guest-review',ownerId:'guest',ownerName:'Guest',status:'red',note:'',
  }])
  vi.mocked(saveMeetingPersonReview).mockResolvedValue({
    ...previous,id:'saved',occurrenceDate:date,status:'green',note:'Completed the follow-up.',
  })

  const user = userEvent.setup()
  render(<MeetingPeople occurrence={occurrence} occurrences={occurrences} loadingEarlierDates={false}/>)
  const table = within(await screen.findByRole('table',{name:'People status history'}))
  expect(getMeetingPeopleReviewHistory).toHaveBeenCalledWith('private-series',date,[earlier])
  expect(table.getAllByRole('columnheader').slice(1).map(header => header.querySelector('time')?.dateTime)).toEqual([date,earlier])
  expect(table.getAllByRole('rowheader')).toHaveLength(2)
  expect(table.getByText('Red').closest('button')).toBeNull()

  await user.click(table.getByRole('button',{name:/Read note for Alex/}))
  const note = within(screen.getByRole('dialog',{name:'People note for Alex'}))
  expect(note.getByText('Follow up next week.')).toBeTruthy()
  await user.click(note.getByRole('button',{name:'Close'}))
  await user.click(table.getByRole('button',{name:/Set status for Alex/}))
  const editor = within(screen.getByRole('dialog',{name:'People status for Alex'}))
  await user.selectOptions(editor.getByLabelText('Status'),'green')
  await user.type(editor.getByLabelText(/Performance note/),'Completed the follow-up.')
  await user.click(editor.getByRole('button',{name:'Save status'}))
  await table.findByRole('button',{name:/Edit status for Alex.*Green/})
  expect(saveMeetingPersonReview).toHaveBeenCalledWith(expect.objectContaining({
    meetingId:'private-series', companyId:'team', occurrenceDate:date,
    personName:'Alex', status:'green', note:'Completed the follow-up.',
  }))
  expect(table.getByRole('button',{name:/Read note for Alex.*Yellow/})).toBeTruthy()
})
