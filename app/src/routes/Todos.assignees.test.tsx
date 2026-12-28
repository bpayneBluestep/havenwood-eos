// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {cleanup,render,screen,waitFor,within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router-dom'

const api=vi.hoisted(()=>({getTodos:vi.fn(),saveTodo:vi.fn(),peekTodos:vi.fn()}))
const state=vi.hoisted(()=>({current:{} as any}))
vi.mock('../api',async()=>({...await vi.importActual('../api'),...api,peekTodos:()=>undefined}))
vi.mock('../state',()=>({useApp:()=>state.current}))

import Todos,{TodoModal} from './Todos'

const people=[{id:'a',name:'Owner A'},{id:'b',name:'Owner B'},{id:'c',name:'Owner C'}]
const company={id:'source',name:'Source team',settings:{scorecardCadences:['weekly'],fiscalYearStartMonth:1},periods:{quarter:'2026-Q4'}}

beforeEach(()=>{
  vi.clearAllMocks()
  api.getTodos.mockResolvedValue({rows:[]})
  api.saveTodo.mockResolvedValue({})
  state.current={
    company, team:people, teams:{source:people}, me:{id:'a',name:'Owner A'},
    nameOf:(id:string)=>people.find(person=>person.id===id)?.name||'',
    companies:[company], itemTeamMapping:true,
  }
})
afterEach(()=>cleanup())

it('shows every team member as a checkbox and saves multiple assignees',async()=>{
  const user=userEvent.setup()
  render(<MemoryRouter><TodoModal initial={null} companyId="source" team={people} defaultOwnerId="a" defaultOwnerName="Owner A" onClose={()=>{}} onSaved={()=>{}}/></MemoryRouter>)
  const picker=screen.getByRole('group',{name:'Assignees'})
  expect((within(picker).getByRole('checkbox',{name:'Owner A'}) as HTMLInputElement).checked).toBe(true)
  expect((within(picker).getByRole('checkbox',{name:'Owner B'}) as HTMLInputElement).checked).toBe(false)
  expect((within(picker).getByRole('checkbox',{name:'Owner C'}) as HTMLInputElement).checked).toBe(false)
  await user.click(within(picker).getByRole('checkbox',{name:'Owner B'}))
  await user.type(screen.getByLabelText('Action Item'),'Shared follow-up')
  await user.click(screen.getByRole('button',{name:'Save'}))
  await waitFor(()=>expect(api.saveTodo).toHaveBeenCalledWith(expect.objectContaining({
    title:'Shared follow-up',
    ownerId:'a',
    assigneeIds:['a','b'],
  })))
})

it('loads a legacy single owner into the checkbox picker',()=>{
  render(<MemoryRouter><TodoModal initial={{id:'t1',title:'Legacy item',description:'',ownerId:'b',ownerName:'Owner B',status:'open',dueDate:'2099-01-01',personal:false,archivedAt:null,createdByName:'Owner A',completedAt:null,rev:2}} companyId="source" team={people} defaultOwnerId="a" defaultOwnerName="Owner A" onClose={()=>{}} onSaved={()=>{}}/></MemoryRouter>)
  const picker=screen.getByRole('group',{name:'Assignees'})
  expect((within(picker).getByRole('checkbox',{name:'Owner B'}) as HTMLInputElement).checked).toBe(true)
  expect((within(picker).getByRole('checkbox',{name:'Owner A'}) as HTMLInputElement).checked).toBe(false)
})

it('lists every assignee on the action item row',async()=>{
  api.getTodos.mockResolvedValue({rows:[{id:'t1',title:'Pair work',ownerId:'a',ownerName:'Owner A',assigneeIds:['a','b'],assigneeNames:['Owner A','Owner B'],status:'open',dueDate:'2099-01-01',personal:false,rev:1}]})
  render(<MemoryRouter><Todos/></MemoryRouter>)
  const row=await screen.findByRole('button',{name:'Pair work'})
  const owner=row.closest('.action-item-row')!.querySelector('.rowitem__owner')!
  expect(owner.textContent).toContain('Owner A')
  expect(owner.textContent).toContain('Owner B')
})
