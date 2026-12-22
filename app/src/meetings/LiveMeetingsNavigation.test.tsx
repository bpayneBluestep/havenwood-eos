// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest'
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import type {LiveSessionView} from '../../../platform/liveSessionModel'

const api=vi.hoisted(()=>({getLiveSessions:vi.fn(),liveSessionAction:vi.fn(),getMeetingTypes:vi.fn(),sendMeetingPresence:vi.fn(),saveTodo:vi.fn(),saveIssue:vi.fn(),saveHeadline:vi.fn()}))
vi.mock('../api',async importOriginal=>({...await importOriginal<typeof import('../api')>(),...api}))
vi.mock('../state',()=>({useApp:()=>({me:{id:'member',name:'Member'},liveMeetings:true,teams:{},team:[],company:{id:'team'},companies:[{id:'team',name:'Team'}],multiCompany:false,itemTeamMapping:true,issueTeamMapping:true})}))
vi.mock('./MeetingNotes',()=>({default:()=>null}))
vi.mock('./MeetingAttendees',()=>({default:()=>null}))
vi.mock('../routes/L10',()=>({default:({refreshRevision}:{refreshRevision?:number})=>refreshRevision?<p>Review lists refreshed</p>:null}))
vi.mock('../routes/Issues',async importOriginal=>({...await importOriginal<typeof import('../routes/Issues')>(),default:()=>null}))

import LiveMeetings from './LiveMeetings'

const session:LiveSessionView={
 id:'live-1',companyId:'team',meetingId:'',date:'2026-12-09',title:'Example meeting',
 hostId:'host',hostName:'Host',status:'running',startedAt:1000,endedAt:null,
 activeStartedAt:1000,activeIndex:1,rev:2,joined:true,canControl:false,canEnd:true,
 serverNow:2000,participants:[{userId:'host',name:'Host',joinedAt:1000,rating:null,updatedAt:1000},{userId:'member',name:'Member',joinedAt:1500,rating:null,updatedAt:1500}],
 sections:[{id:'segue',label:'Segue',minutes:5,spentMs:1000},{id:'headlines',label:'Headlines',minutes:5,spentMs:0},{id:'conclude',label:'Conclusion',minutes:5,spentMs:0}]
}

afterEach(()=>{cleanup();vi.clearAllMocks()})

it('shows Back and Next to a joined participant and sends a shared section change',async()=>{
 api.getMeetingTypes.mockResolvedValue({types:[]})
 api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:2000})
 api.sendMeetingPresence.mockResolvedValue(undefined)
 api.liveSessionAction.mockImplementation(async(input:{command:string;index?:number})=>({...session,activeIndex:input.index??1,rev:3,serverNow:3000}))
 render(<MemoryRouter><LiveMeetings companyId="team" requestedSessionId={session.id}/></MemoryRouter>)
 const back=await screen.findByRole('button',{name:'Back'})
 expect(screen.getByRole('button',{name:'Next'})).toBeTruthy()
 expect(screen.queryByRole('button',{name:'Pause'})).toBeNull()
 fireEvent.click(back)
 await waitFor(()=>expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'select',sessionId:'live-1',index:0,rev:2})))
})

it.each([
 ['Action Item', 'New action item', 'Save', 'saveTodo', 'title'],
 ['Issue', 'New issue', 'Save', 'saveIssue', 'title'],
 ['Headline', 'New headline', 'Add headline', 'saveHeadline', 'body'],
] as const)('creates a team %s from the controls and refreshes the review lists',async(label,dialogTitle,saveLabel,saveAction,valueKey)=>{
 api.getMeetingTypes.mockResolvedValue({types:[]})
 api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:2000})
 api.sendMeetingPresence.mockResolvedValue(undefined)
 api[saveAction].mockResolvedValue({})
 render(<MemoryRouter><LiveMeetings companyId="team" requestedSessionId={session.id}/></MemoryRouter>)

 const button=await screen.findByRole('button',{name:'New'})
 const controls=screen.getByRole('button',{name:'End meeting'}).parentElement!
 expect(within(controls).getAllByRole('button').slice(-2)).toEqual([screen.getByRole('button',{name:'End meeting'}),button])
 fireEvent.click(button)
 const menu=screen.getByRole('group',{name:'New'})
 expect(within(menu).getAllByRole('button').map(item=>item.textContent)).toEqual(['Action Item','Issue','Headline'])
 fireEvent.click(within(menu).getByRole('button',{name:label}))
 const dialog=screen.getByRole('dialog',{name:dialogTitle})
 fireEvent.change(within(dialog).getByRole('textbox',{name:label}),{target:{value:'Follow up'}})
 fireEvent.click(within(dialog).getByRole('button',{name:saveLabel}))

 await screen.findByText('Review lists refreshed')
 expect(api[saveAction]).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({companyId:'team',[valueKey]:'Follow up'}))
 expect(api[saveAction].mock.calls[0][0]).not.toHaveProperty('meetingId')
 expect(api.liveSessionAction).not.toHaveBeenCalled()
})

it('creates a private issue for the current meeting date with no team sharing by default',async()=>{
 const privateSession={...session,meetingId:'private-meeting'}
 const onSaved=vi.fn()
 api.getMeetingTypes.mockResolvedValue({types:[]})
 api.getLiveSessions.mockResolvedValue({sessions:[privateSession],serverNow:2000})
 api.sendMeetingPresence.mockResolvedValue(undefined)
 api.saveIssue.mockResolvedValue({})
 render(<MemoryRouter><LiveMeetings companyId="team" meetingId={privateSession.meetingId} date={privateSession.date} requestedSessionId={privateSession.id}
  privateItemContext={{attendees:[{id:'member',name:'Member'}],onSaved}}/></MemoryRouter>)

 fireEvent.click(await screen.findByRole('button',{name:'New'}))
 fireEvent.click(within(screen.getByRole('group',{name:'New'})).getByRole('button',{name:'Issue'}))
 const dialog=screen.getByRole('dialog',{name:'New issue'})
 fireEvent.change(within(dialog).getByRole('textbox',{name:'Issue'}),{target:{value:'Private follow-up'}})
 fireEvent.click(within(dialog).getByRole('button',{name:'Save'}))

 await waitFor(()=>expect(onSaved).toHaveBeenCalledTimes(1))
 expect(api.saveIssue).toHaveBeenCalledWith(expect.objectContaining({companyId:'team',meetingId:'private-meeting',occurrenceDate:privateSession.date,assignedTeamIds:[]}))
})
