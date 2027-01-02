// @vitest-environment jsdom
import {cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {MemoryRouter, Route, Routes, useLocation} from 'react-router-dom'
import {getLiveSessions, getMeetingPreview, getMeetingTypes, liveSessionAction} from '../api'
import type {CompanyBrief} from '../api'
import {defaultMeetingTypes} from '../../../platform/meetingTypes'
import Meetings from './Meetings'
import MeetingPreview from './MeetingPreview'

vi.mock('../api',async importOriginal=>({
  ...await importOriginal<typeof import('../api')>(),
  getLiveSessions:vi.fn(),getMeetingPreview:vi.fn(),getMeetingTypes:vi.fn(),liveSessionAction:vi.fn(),
}))
vi.mock('../state',()=>({useApp:()=>({company:companies[1],companies,multiCompany:true,liveMeetings:true,me:{id:'member'},team:[]})}))
vi.mock('./L10',()=>({default:({companyId,section}:{companyId:string;section:string})=><p>{companyId} {section} content</p>}))
vi.mock('./Issues',()=>({default:({companyId}:{companyId:string})=><p>{companyId} issues content</p>}))

const companies=[
  {id:'first',name:'First team',settings:{},periods:{}} as CompanyBrief,
  {id:'second',name:'Second team',settings:{},periods:{}} as CompanyBrief,
]
const types=defaultMeetingTypes()
const sections=types[0].sections
beforeEach(()=>{
  vi.mocked(getMeetingTypes).mockResolvedValue({rev:0,types})
  vi.mocked(getLiveSessions).mockResolvedValue({sessions:[],serverNow:0})
})
afterEach(()=>{cleanup();vi.clearAllMocks()})

function SelectedOccurrence(){
  const location=useLocation()
  return <h1>{location.pathname}{location.search}</h1>
}

function mount(path='/meetings'){
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/meetings" element={<Meetings/>}/>
    <Route path="/meetings/preview" element={<MeetingPreview/>}/>
    <Route path="/meetings/:id" element={<SelectedOccurrence/>}/>
  </Routes></MemoryRouter>)
}

it('uses the team and meeting type from the lobby to open the scheduled one-on-one preview',async()=>{
  vi.mocked(getMeetingPreview).mockResolvedValue({
    name:'One-on-one',scope:'private',sections:types[1].sections,occurrence:{id:'scheduled',date:'2027-01-05'},
  })
  mount()
  const picker=await screen.findByRole('combobox',{name:'Meeting type'})
  fireEvent.change(picker,{target:{value:'one-on-one'}})
  const preview=screen.getByRole('button',{name:'Meeting preview'})
  expect(screen.queryByRole('button',{name:'Past meetings'})).toBeNull()
  fireEvent.click(preview)
  await screen.findByRole('heading',{name:'/meetings/scheduled?date=2027-01-05'})
  expect(getMeetingPreview).toHaveBeenCalledExactlyOnceWith('second','one-on-one')
  expect(liveSessionAction).not.toHaveBeenCalled()
})

it('displays the selected Tactical agenda and browses its team content without a live session',async()=>{
  vi.mocked(getMeetingPreview).mockResolvedValue({name:'Tactical',scope:'team',sections})
  mount('/meetings/preview?team=first&type=l10')
  expect(await screen.findByText('First team · Tactical')).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Issues'}))
  expect(await screen.findByText('first issues content')).toBeTruthy()
  fireEvent.click(screen.getByRole('button',{name:'Conclusion'}))
  expect(screen.getByRole('heading',{name:'Rate this Tactical meeting'})).toBeTruthy()
  expect(screen.queryByRole('button',{name:'Save rating'})).toBeNull()
  expect(getLiveSessions).not.toHaveBeenCalled()
  expect(liveSessionAction).not.toHaveBeenCalled()
})

it('shows the selected private template if there is no scheduled occurrence',async()=>{
  vi.mocked(getMeetingPreview).mockResolvedValue({name:'One-on-one',scope:'private',sections:types[1].sections})
  mount('/meetings/preview?team=second&type=one-on-one')
  expect(await screen.findByText(/Schedule this meeting to see its attendee guides/)).toBeTruthy()
  expect(screen.getByRole('button',{name:'Headlines'})).toBeTruthy()
  expect(screen.queryByText(/second.*content/)).toBeNull()
  expect(liveSessionAction).not.toHaveBeenCalled()
})

it('does not load a preview for a team outside the caller’s team list',async()=>{
  mount('/meetings/preview?team=unavailable&type=l10')
  expect(await screen.findByText(/Select an available team/)).toBeTruthy()
  expect(getMeetingPreview).not.toHaveBeenCalled()
})
