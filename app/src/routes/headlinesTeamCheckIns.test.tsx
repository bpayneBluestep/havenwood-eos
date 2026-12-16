// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {cleanup,render,screen,within} from '@testing-library/react'
import type {Meeting,MeetingCheckIn} from '../api'

const api=vi.hoisted(()=>({
  getHeadlines:vi.fn(),
  getHeadlineCascadeTeams:vi.fn(),
  getMeetings:vi.fn(),
  getMeeting:vi.fn(),
  getMeetingCheckIns:vi.fn(),
  saveMeetingCheckIn:vi.fn(),
}))
const state=vi.hoisted(()=>({current:{} as any}))
vi.mock('../api',async()=>({...await vi.importActual('../api'),...api}))
vi.mock('../state',()=>({useApp:()=>state.current}))

import Headlines from './Headlines'

const company={id:'trisha-team',name:'Josh & Trisha'}
const oneOnOne:Meeting={id:'meet-old',companyId:company.id,companyName:company.name,kind:'meeting',title:'One-on-one',attendees:[{id:'josh',name:'Joshua Gardner'},{id:'trisha',name:'Trisha Robertson'}],recurrence:{freq:'none',start:'2026-12-02',until:''},nextDate:null,archivedAt:null,canEdit:true,rev:1,meetingTypeId:'one-on-one'}
const newer:Meeting={...oneOnOne,id:'meet-new',recurrence:{freq:'none',start:'2026-12-08',until:''}}
const teamMeeting:Meeting={...oneOnOne,id:'meet-team',title:'Tactical',meetingTypeId:'l10'}
const older:MeetingCheckIn={id:'c-old',meetingId:'meet-old',occurrenceDate:'2026-12-02',ownerId:'trisha',ownerName:'Trisha Robertson',head:2,heart:2,hands:2,note:'Older note',updatedAt:'2026-12-02T12:00:00Z',rev:1}
const latest:MeetingCheckIn={id:'c-new',meetingId:'meet-new',occurrenceDate:'2026-12-08',ownerId:'trisha',ownerName:'Trisha Robertson',head:4,heart:5,hands:5,note:'',updatedAt:'2026-12-08T14:00:00Z',rev:1}
const josh:MeetingCheckIn={id:'c-josh',meetingId:'meet-old',occurrenceDate:'2026-12-02',ownerId:'josh',ownerName:'Joshua Gardner',head:3,heart:4,hands:5,note:'',updatedAt:'2026-12-02T12:00:00Z',rev:1}

beforeEach(()=>{
  vi.clearAllMocks()
  state.current={company,team:[],me:{id:'josh',name:'Joshua Gardner'},companies:[company]}
  api.getHeadlines.mockResolvedValue({rows:[]})
  api.getHeadlineCascadeTeams.mockResolvedValue({rows:[]})
  api.getMeetings.mockResolvedValue({rows:[oneOnOne,newer,teamMeeting]})
  api.getMeeting.mockImplementation(async(id:string)=>({meeting:id==='meet-new'?newer:oneOnOne,occurrences:[{date:id==='meet-new'?'2026-12-08':'2026-12-02',cancelled:false,attendees:oneOnOne.attendees,changed:false}],roster:[]}))
  api.getMeetingCheckIns.mockImplementation(async(id:string)=>id==='meet-new'?[latest]:id==='meet-old'?[older,josh]:[{...latest,id:'team-check',meetingId:'meet-team',note:'Team agenda check-in'}])
})
afterEach(cleanup)

it('shows the latest private 1:1 check-in for each person on the Headlines page',async()=>{
  render(<Headlines/>)
  const section=await screen.findByRole('region',{name:'Head, Heart and Hands'})
  const trisha=within(section).getByText('Trisha Robertson').closest('article')!
  const joshRow=within(section).getByText('Joshua Gardner').closest('article')!
  expect(within(trisha).getByText('Head: 4')).toBeTruthy()
  expect(within(trisha).getByText('Heart: 5')).toBeTruthy()
  expect(within(trisha).getByText('Hands: 5')).toBeTruthy()
  expect(within(trisha).getByText('Dec 8')).toBeTruthy()
  expect(within(joshRow).getByText('Head: 3')).toBeTruthy()
  expect(within(section).queryByText('Older note')).toBeNull()
  expect(within(section).queryByText('Head: 2')).toBeNull()
  expect(within(section).queryByRole('button',{name:/save check-in/i})).toBeNull()
  expect(within(section).queryByLabelText('Head rating')).toBeNull()
  expect(api.getMeetings).toHaveBeenCalledWith(company.id)
  expect(api.getMeetingCheckIns).not.toHaveBeenCalledWith('meet-team',expect.anything())
  expect(api.saveMeetingCheckIn).not.toHaveBeenCalled()
})

it('does not add Head, Heart and Hands to an embedded meeting headlines section',async()=>{
  render(<Headlines embedded companyId={company.id} initialRows={[]}/>)
  expect(await screen.findByLabelText('Permanent headlines')).toBeTruthy()
  expect(screen.queryByRole('region',{name:'Head, Heart and Hands'})).toBeNull()
  expect(api.getMeetings).not.toHaveBeenCalled()
})
