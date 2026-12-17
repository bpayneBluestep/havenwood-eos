// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest'
import {render,screen,fireEvent,within,cleanup} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
const api=vi.hoisted(()=>({getMy90:vi.fn(),peekMy90:vi.fn(),setTodoStatus:vi.fn(),toggleTodoCompletion:vi.fn(),setRockStatus:vi.fn(),saveMilestone:vi.fn()}))
vi.mock('../api',()=>api)
vi.mock('../state',()=>({useApp:()=>({me:{id:'a',name:'Alex Example'},multiCompany:true,teams:{one:[{id:'a',name:'Alex Example'},{id:'b',name:'Zara Example'}]}})}))
import My90 from './My90'
afterEach(()=>{cleanup();vi.clearAllMocks()})
const milestone=(id:string,title:string,ownerId:string,dueDate:string|null,done=false)=>({id,title,ownerId,dueDate,done,completedAt:null})
const data={todos:[{id:'t1',title:'Zulu action',ownerId:'a',ownerName:'Alex Example',dueDate:'2099-02-01',companyName:'Team A',status:'open',rev:3},{id:'t2',title:'Alpha action',ownerId:'b',ownerName:'Zara Example',dueDate:'2099-01-01',companyName:'Team B',status:'open',rev:4}],rocks:[{id:'r1',title:'Zulu rock',ownerId:'a',ownerName:'Alex Example',dueDate:'2099-02-01',companyName:'Team A',status:'on_track',milestones:[milestone('m1b','Later milestone','a','2020-02-01'),milestone('m1c','Undated milestone','a',null),milestone('m1','Late milestone','a','2020-01-01')],rev:3},{id:'r2',title:'Alpha rock',ownerId:'b',ownerName:'Zara Example',dueDate:'2099-01-01',companyName:'Team B',status:'on_track',milestones:[milestone('m2','Future milestone','b','2099-01-01')],rev:4}],milestones:[{rockId:'r1',rockTitle:'Zulu rock',companyName:'Team A',milestone:milestone('m3','Zulu milestone','a','2099-02-01')},{rockId:'r2',rockTitle:'Alpha rock',companyName:'Team B',milestone:milestone('m4','Alpha milestone','b','2099-01-01')}],measurables:[]}
async function setup(){api.getMy90.mockResolvedValue(data);render(<MemoryRouter><My90/></MemoryRouter>);return screen.findByRole('table',{name:'My Action Items'})}
function openFilter(table:HTMLElement,label:string,name:string){fireEvent.click(within(table).getByRole('button',{name:`Filter ${label} in ${name}`}));return within(screen.getByRole('dialog',{name:`Filter ${label} in ${name}`}))}
it('sorts and filters each dashboard table independently',async()=>{
 const actions=await setup();fireEvent.click(within(actions).getByRole('button',{name:'Action Item'}));expect(within(actions).getAllByRole('row')[1].textContent).toContain('Alpha action');fireEvent.click(within(actions).getByRole('button',{name:'Action Item'}));expect(within(actions).getAllByRole('row')[1].textContent).toContain('Zulu action');
 let filter=openFilter(actions,'Team','My Action Items');fireEvent.change(filter.getByLabelText('Value'),{target:{value:'Team B'}});fireEvent.click(filter.getByRole('button',{name:'Close'}));expect(within(actions).queryByText('Zulu action')).toBeNull();expect(within(actions).getByText('Alpha action')).toBeTruthy();
 const rocks=screen.getByRole('table',{name:'My Rocks'});expect(within(rocks).getAllByRole('row')).toHaveLength(3);filter=openFilter(rocks,'Status','My Rocks');fireEvent.change(filter.getByLabelText('Value'),{target:{value:'off_track'}});fireEvent.click(filter.getByRole('button',{name:'Close'}));expect(within(rocks).getByText('Zulu rock')).toBeTruthy();expect(within(rocks).queryByText('Alpha rock')).toBeNull();
 expect(screen.queryByRole('table',{name:'My open milestones'})).toBeNull();
 expect(screen.queryByRole('rowgroup',{name:'Milestones for Zulu rock'})).toBeNull();
 fireEvent.click(within(rocks).getByRole('button',{name:'Show milestones for Zulu rock'}));
 const details=screen.getByRole('rowgroup',{name:'Milestones for Zulu rock'});
 expect(within(details).getAllByRole('row').map(row=>row.textContent)).toEqual(['AELate milestoneJan 1, 2020','AELater milestoneFeb 1, 2020','AEUndated milestoneAdd due date']);
 fireEvent.click(within(rocks).getByRole('button',{name:'Hide milestones for Zulu rock'}));expect(screen.queryByRole('rowgroup',{name:'Milestones for Zulu rock'})).toBeNull();
 expect(api.setTodoStatus).not.toHaveBeenCalled();expect(api.toggleTodoCompletion).not.toHaveBeenCalled();expect(api.saveMilestone).not.toHaveBeenCalled();
});
it('saves an expanded milestone due date on Enter',async()=>{
 api.saveMilestone.mockResolvedValue({});await setup();
 const rocks=screen.getByRole('table',{name:'My Rocks'});
 fireEvent.click(within(rocks).getByRole('button',{name:'Show milestones for Zulu rock'}));
 fireEvent.click(screen.getByRole('button',{name:'Edit due date for Late milestone'}));
 const input=screen.getByLabelText('Due date for Late milestone');
 fireEvent.change(input,{target:{value:'2026-12-12'}});
 fireEvent.keyDown(input,{key:'Enter'});
 await screen.findByRole('button',{name:'Edit due date for Late milestone'});
 expect(api.saveMilestone).toHaveBeenCalledWith('r1',{id:'m1',dueDate:'2026-12-12'},3);
});
it('filters dates by inclusive ranges and milestone completion state',async()=>{
 const actions=await setup();let filter=openFilter(actions,'Due date','My Action Items');fireEvent.change(filter.getByLabelText('From'),{target:{value:'2099-01-01'}});fireEvent.change(filter.getByLabelText('Through'),{target:{value:'2099-01-31'}});fireEvent.click(filter.getByRole('button',{name:'Close'}));expect(within(actions).getAllByRole('row')).toHaveLength(2);expect(within(actions).getByText('Alpha action')).toBeTruthy();
 const rocks=screen.getByRole('table',{name:'My Rocks'});filter=openFilter(rocks,'Milestones','My Rocks');fireEvent.change(filter.getByLabelText('Value'),{target:{value:'overdue'}});fireEvent.click(filter.getByRole('button',{name:'Close'}));expect(within(rocks).getAllByRole('row')).toHaveLength(2);expect(within(rocks).getByText('Zulu rock')).toBeTruthy();
 for(const [name,headers] of [['My Action Items',['Owner','Due date','Team','Action Item']],['My Rocks',['Owner','Due date','Team','Rock','Milestones','Status']]] as const){const table=screen.getByRole('table',{name});for(const label of headers){expect(within(table).getByRole('button',{name:label})).toBeTruthy();expect(within(table).getByRole('button',{name:`Filter ${label} in ${name}`})).toBeTruthy()}}
});
