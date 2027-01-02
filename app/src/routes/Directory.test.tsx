// @vitest-environment jsdom
import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest'
import {render,screen,fireEvent,cleanup} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import Directory from './Directory'
import {getDirectoryPeople,getDirectoryPersonWork,getMemberWorkGuide} from '../api'
import {MemberProfilesContext} from '../lib/memberProfiles'
vi.mock('../api',()=>({getDirectoryPeople:vi.fn(),getDirectoryPersonWork:vi.fn(),getMemberWorkGuide:vi.fn()}))
vi.mock('../state',()=>({useApp:()=>({me:{id:'p1'},companies:[{id:'t1',name:'Team A'},{id:'t2',name:'Team B'}]})}))
beforeEach(()=>{vi.mocked(getDirectoryPersonWork).mockResolvedValue({seats:[],rocks:[],todos:[],measurables:[]})})
afterEach(()=>{cleanup();vi.resetAllMocks()})
const reply={people:[{id:'p1',rosterName:'Full Person A',source:null,profile:{preferredName:'Preferred'},teamIds:['t1'],contactsVerified:false},{id:'p2',rosterName:'Full Person B',source:null,profile:null,teamIds:['t2'],contactsVerified:false}],contactsVerified:false,phone:null,companyMappingVerified:false,deactivationAuthority:false}
function mount(path='/directory'){return render(<MemoryRouter initialEntries={[path]}><MemberProfilesContext.Provider value={{enabled:true,profiles:{p1:{preferredName:'Preferred',photo:'',rev:1}},people:[{id:'p1',name:'Full Person A'}]}}><Directory/></MemberProfilesContext.Provider></MemoryRouter>)}
describe('Directory',()=>{
 it('opens a permitted colleague’s guide as part of their read-only profile',async()=>{
   vi.mocked(getDirectoryPeople).mockResolvedValue({
     ...reply,people:reply.people.map(person=>({...person,canReadWorkGuide:person.id==='p2'})),
   })
   vi.mocked(getMemberWorkGuide).mockResolvedValue({guide:{purpose:'Coach new employees'}})
   mount()
   fireEvent.click(await screen.findByRole('button',{name:'View Full Person B (p2)'}))
   expect(await screen.findByText('Coach new employees')).toBeTruthy()
   expect(screen.getByRole('heading',{name:'How to work with me'})).toBeTruthy()
   expect(screen.queryByRole('button',{name:'Save profile'})).toBeNull()
   expect(getMemberWorkGuide).toHaveBeenCalledExactlyOnceWith('p2')
 })
 it('searches full and preferred names and filters accessible teams',async()=>{vi.mocked(getDirectoryPeople).mockResolvedValue(reply);mount();await screen.findByRole('button',{name:'View Full Person A (p1)'});fireEvent.change(screen.getByRole('searchbox'),{target:{value:'Preferred'}});expect(screen.queryByRole('button',{name:'View Full Person B (p2)'})).toBeNull();fireEvent.change(screen.getByRole('searchbox'),{target:{value:''}});fireEvent.change(screen.getByRole('combobox',{name:'Team'}),{target:{value:'t2'}});expect(screen.queryByRole('button',{name:'View Full Person A (p1)'})).toBeNull();expect(screen.getByRole('button',{name:'View Full Person B (p2)'})).toBeTruthy();expect(screen.queryByRole('combobox',{name:'Site'})).toBeNull()})
 it('opens read-first details with full identity and self-profile link',async()=>{vi.mocked(getDirectoryPeople).mockResolvedValue(reply);mount();fireEvent.click(await screen.findByRole('button',{name:'View Full Person A (p1)'}));expect(screen.getByRole('dialog')).toBeTruthy();expect(screen.getByRole('link',{name:'Edit My Profile'}).getAttribute('href')).toBe('/my-profile');expect(screen.getByText('Not available from the current source.')).toBeTruthy();expect(screen.queryByRole('link',{name:/@/})).toBeNull()})
 it('does not disclose an inaccessible direct-link identity',async()=>{vi.mocked(getDirectoryPeople).mockResolvedValue(reply);mount('/directory?person=hidden');expect(await screen.findByText('This person is not available in your directory.')).toBeTruthy();expect(screen.queryByText('hidden')).toBeNull();expect(getDirectoryPersonWork).not.toHaveBeenCalled()})
 it('shows verified work email only and preserves distinct same-name people',async()=>{const person={...reply.people[0],source:{id:'p1',fullName:'Same Name',firstLast:'Same Name',email:'person@example.com'},contactsVerified:true};vi.mocked(getDirectoryPeople).mockResolvedValue({...reply,people:[person,{...person,id:'p2',source:{...person.source,id:'p2'},teamIds:['t2']}]});mount();const buttons=await screen.findAllByRole('button',{name:/View Same Name/});expect(buttons).toHaveLength(2);fireEvent.click(buttons[0]);expect(screen.getByRole('link',{name:'person@example.com'}).getAttribute('href')).toBe('mailto:person@example.com')})
 it('loads work only after opening a permitted person and renders safe routes',async()=>{vi.mocked(getDirectoryPeople).mockResolvedValue(reply);vi.mocked(getDirectoryPersonWork).mockResolvedValue({seats:[{id:'seatA',title:'Seat A',companyId:'companyA'}],rocks:[{id:'rockA',title:'Rock A',teamId:'t1'}],todos:[],measurables:[]});mount();const button=await screen.findByRole('button',{name:'View Full Person A (p1)'});expect(getDirectoryPersonWork).not.toHaveBeenCalled();fireEvent.click(button);expect((await screen.findByRole('link',{name:'Seat A'})).getAttribute('href')).toBe('/accountability?seat=seatA&company=companyA');expect(screen.getByRole('link',{name:'Rock A'}).getAttribute('href')).toBe('/work?kind=rock&id=rockA&team=t1');expect(screen.getByText('No authorized Action Items.')).toBeTruthy();expect(getDirectoryPersonWork).toHaveBeenCalledWith('p1')})
 it('shows endpoint errors without a staff fallback',async()=>{vi.mocked(getDirectoryPeople).mockRejectedValue(Error('Access denied'));mount();expect(await screen.findByText('Access denied')).toBeTruthy();expect(screen.queryByRole('list',{name:'People'})).toBeNull()})
})
