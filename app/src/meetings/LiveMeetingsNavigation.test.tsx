// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest'
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import type {LiveSessionView} from '../../../platform/liveSessionModel'

const api=vi.hoisted(()=>({getLiveSessions:vi.fn(),liveSessionAction:vi.fn(),getMeetingTypes:vi.fn(),sendMeetingPresence:vi.fn()}))
vi.mock('../api',()=>api)
vi.mock('../state',()=>({useApp:()=>({me:{id:'member',name:'Member'},liveMeetings:true,teams:{},team:[],company:{id:'team'},multiCompany:false})}))
vi.mock('./MeetingNotes',()=>({default:()=>null}))
vi.mock('./MeetingAttendees',()=>({default:()=>null}))
vi.mock('../routes/L10',()=>({default:()=>null}))
vi.mock('../routes/Issues',()=>({default:()=>null}))
vi.mock('../lib/TeamSelector',()=>({default:()=>null}))
vi.mock('../lib/ui',()=>({PersonName:({name}:{name:string})=><span>{name}</span>,Modal:()=>null}))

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
