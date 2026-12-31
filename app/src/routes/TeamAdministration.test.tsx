// @vitest-environment jsdom
import {render,screen,waitFor,cleanup} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach,afterEach,it,expect,vi} from 'vitest'
const mocks=vi.hoisted(()=>({adminOverview:vi.fn(),adminTeam:vi.fn(),adminPeople:vi.fn(),adminSetMembership:vi.fn(),adminSetTeamAdmin:vi.fn(),adminSaveTeam:vi.fn(),me:{id:'admin',isAdmin:true,isTeamAdmin:false}}))
vi.mock('../state',()=>({useApp:()=>({me:mocks.me})}))
vi.mock('../api',async()=>({...await vi.importActual('../api'),...mocks}))
import Admin from './Admin'
const team={id:'team',kind:'company',name:'Example team',homeId:'entity',homeName:'Example entity',memberCount:2,archivedAt:null,eosActive:true,rev:3,settingsRev:0,adminIds:['admin'],settings:{}}
beforeEach(()=>{vi.clearAllMocks();mocks.me.id='admin';mocks.me.isAdmin=true;mocks.me.isTeamAdmin=false;mocks.adminOverview.mockResolvedValue({teams:[team],companies:[],admins:[],reach:'unit'});mocks.adminTeam.mockResolvedValue({team,members:[{id:'admin',name:'Team Admin',email:'',former:false},{id:'person',name:'Example Member',email:'',former:false}]});mocks.adminPeople.mockResolvedValue({rows:[]});mocks.adminSaveTeam.mockResolvedValue({team:{...team,archivedAt:'2026-11-18',rev:4}});mocks.adminSetTeamAdmin.mockResolvedValue({team:{...team,rev:4,adminIds:['person']}});mocks.adminSetMembership.mockResolvedValue({team})})
afterEach(()=>{cleanup();vi.restoreAllMocks()})
it('lets system admins assign team administration using the team revision',async()=>{render(<Admin/>);const checkbox=await screen.findByRole('checkbox',{name:'Team admin: Example Member'});await userEvent.setup().click(checkbox);await waitFor(()=>expect(mocks.adminSetTeamAdmin).toHaveBeenCalledWith('team','person',true,3));expect((checkbox as HTMLInputElement).checked).toBe(true)})
it('limits delegated admins to their team membership controls',async()=>{mocks.me.isAdmin=false;mocks.me.isTeamAdmin=true;render(<Admin/>);await screen.findByText('Example Member');expect(screen.queryByRole('checkbox',{name:/Team admin:/})).toBeNull();expect(screen.getAllByRole('button',{name:'Remove'})).toHaveLength(1);expect(screen.queryByRole('button',{name:'+ New team'})).toBeNull();expect(screen.queryByRole('button',{name:'Settings'})).toBeNull();await userEvent.setup().type(screen.getByRole('textbox',{name:'Search staff to add'}),'Example');await waitFor(()=>expect(mocks.adminPeople).toHaveBeenCalledWith('Example','team'))})

it('lets delegated admins remove another member but not themself',async()=>{
 mocks.me.isAdmin=false;mocks.me.isTeamAdmin=true;const confirm=vi.spyOn(window,'confirm').mockReturnValue(true);render(<Admin/>);const user=userEvent.setup()
 await screen.findByText('Example Member');expect(screen.getAllByRole('button',{name:'Remove'})).toHaveLength(1)
 await user.click(screen.getByRole('button',{name:'Remove'}));expect(confirm).toHaveBeenCalledWith('Remove Example Member from Example team?')
 await waitFor(()=>expect(mocks.adminSetMembership).toHaveBeenCalledWith('team','person',false,3))
})

it('lets a system admin remove a company team from its row menu after confirmation',async()=>{
 const confirm=vi.spyOn(window,'confirm').mockReturnValue(true);render(<Admin/>);const user=userEvent.setup()
 await user.click(await screen.findByRole('button',{name:'Actions for Example team'}))
 await user.click(screen.getByRole('menuitem',{name:'Delete team'}))
 expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Its data stays intact'))
 await waitFor(()=>expect(mocks.adminSaveTeam).toHaveBeenCalledWith({companyId:'team',archived:true,rev:3}))
 await screen.findByRole('button',{name:'Show archived (1)'})
})
it('does not send a delete request when confirmation is cancelled',async()=>{
 vi.spyOn(window,'confirm').mockReturnValue(false);render(<Admin/>);const user=userEvent.setup()
 await user.click(await screen.findByRole('button',{name:'Actions for Example team'}));await user.click(screen.getByRole('menuitem',{name:'Delete team'}))
 expect(mocks.adminSaveTeam).not.toHaveBeenCalled()
})
it('does not show team action menus to delegated team admins',async()=>{
 mocks.me.isAdmin=false;mocks.me.isTeamAdmin=true;render(<Admin/>);await screen.findByText('Example Member')
 expect(screen.queryByRole('button',{name:'Actions for Example team'})).toBeNull();expect(screen.queryByRole('button',{name:'Delete team'})).toBeNull()
})

it('lets a delegated user create a team only in a company that the server offers',async()=>{
 mocks.me.isAdmin=false
 const newTeam={...team,id:'new',kind:'custom',name:'New team',homeId:'north',homeName:'North'}
 mocks.adminOverview.mockResolvedValue({teams:[],companies:[{id:'north',name:'North'}],admins:[],reach:'top'})
 mocks.adminSaveTeam.mockResolvedValue({team:newTeam,canManageMembership:false})
 render(<Admin/>)
 const user=userEvent.setup()
 await user.click(await screen.findByRole('button',{name:'+ New team'}))
 expect(screen.getByRole('option',{name:'North'})).toBeTruthy()
 expect(screen.getAllByRole('option')).toHaveLength(1)
 await user.type(screen.getByRole('textbox',{name:'Team name'}),'New team')
 await user.click(screen.getByRole('button',{name:'Create team'}))
 expect(await screen.findByText('Created New team in North.')).toBeTruthy()
 expect(mocks.adminSaveTeam).toHaveBeenCalledWith({displayName:'New team',homeCompanyId:'north'})
 expect(mocks.adminTeam).not.toHaveBeenCalled()
})

it('selects the default company first and refreshes access when the creator joins',async()=>{
 mocks.me.isAdmin=false
 const newTeam={...team,id:'new',kind:'custom',name:'New team',homeId:'north',homeName:'North'}
 mocks.adminOverview.mockResolvedValue({teams:[],companies:[{id:'another',name:'Another'},{id:'north',name:'North'}],defaultCompanyId:'north',admins:[],reach:'top'})
 mocks.adminSaveTeam.mockResolvedValue({team:newTeam,canManageMembership:false,joinedTeam:true})
 const refresh=vi.fn()
 render(<Admin onChanged={refresh}/>)
 const user=userEvent.setup()
 await user.click(await screen.findByRole('button',{name:'+ New team'}))
 expect(screen.getByLabelText<HTMLSelectElement>('Home company').value).toBe('north')
 await user.type(screen.getByRole('textbox',{name:'Team name'}),'New team')
 await user.click(screen.getByRole('button',{name:'Create team'}))
 expect(await screen.findByText('Created New team in North.')).toBeTruthy()
 expect(mocks.adminSaveTeam).toHaveBeenCalledWith({displayName:'New team',homeCompanyId:'north'})
 expect(refresh).toHaveBeenCalledTimes(1)
 expect(mocks.adminTeam).not.toHaveBeenCalled()
})

it('opens a newly created team for member additions without exposing removal or role controls',async()=>{
 mocks.me.isAdmin=false
 const created={...team,id:'new',kind:'custom',name:'New team',homeId:'north',homeName:'North',canRemoveMembers:false}
 const creator={id:'admin',name:'Team Creator',email:'',former:false}
 const colleague={id:'colleague',name:'Local Colleague',email:'',former:false}
 mocks.adminOverview.mockResolvedValue({teams:[],companies:[{id:'north',name:'North'}],defaultCompanyId:'north'})
 mocks.adminSaveTeam.mockResolvedValue({team:created,canManageMembership:true,joinedTeam:true})
 mocks.adminTeam.mockResolvedValueOnce({team:created,members:[creator]})
  .mockResolvedValue({team:{...created,rev:4},members:[creator,colleague]})
 mocks.adminPeople.mockResolvedValue({rows:[{...colleague,teamIds:[]}]})
 mocks.adminSetMembership.mockResolvedValue({team:{...created,rev:4}})
 render(<Admin/>)
 const user=userEvent.setup()
 await user.click(await screen.findByRole('button',{name:'+ New team'}))
 await user.type(screen.getByRole('textbox',{name:'Team name'}),'New team')
 await user.click(screen.getByRole('button',{name:'Create team'}))
 await screen.findByText('Team Creator')
 await user.type(screen.getByRole('textbox',{name:'Search staff to add'}),'Colleague')
 await user.click(await screen.findByRole('button',{name:/^Add$/}))
 expect(mocks.adminSetMembership).toHaveBeenCalledWith('new','colleague',true,3)
 await screen.findByText('Local Colleague')
 expect(screen.queryByRole('button',{name:'Remove'})).toBeNull()
 expect(screen.queryByRole('checkbox',{name:/Team admin:/})).toBeNull()
})
