// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router-dom'

const api=vi.hoisted(()=>({getTodos:vi.fn(),saveTodo:vi.fn(),setTodoDueDate:vi.fn(),peekTodos:vi.fn(),getMeetingOccurrence:vi.fn()}))
const state=vi.hoisted(()=>({current:{} as any}))
vi.mock('../api',async()=>({...await vi.importActual('../api'),...api,peekTodos:()=>undefined}))
vi.mock('../state',()=>({useApp:()=>state.current}))

import Todos,{TodoModal} from './Todos'
import type {Todo} from '../api'

const people=[{id:'a',name:'Owner A'},{id:'b',name:'Owner B'},{id:'c',name:'Owner C'}]
const outsiders=[{id:'z',name:'Other Team Person'}]
const company={id:'source',name:'Source team',settings:{scorecardCadences:['weekly'],fiscalYearStartMonth:1},periods:{quarter:'2026-Q4'}}
const otherCompany={id:'other',name:'Other team',settings:{scorecardCadences:['weekly'],fiscalYearStartMonth:1},periods:{quarter:'2026-Q4'}}

beforeEach(()=>{
  vi.clearAllMocks()
  api.getTodos.mockResolvedValue({rows:[]})
  api.saveTodo.mockResolvedValue({})
  state.current={
    company, team:people, teams:{source:people, other:outsiders}, me:{id:'a',name:'Owner A'},
    nameOf:(id:string)=>people.find(person=>person.id===id)?.name||'',
    companies:[company, otherCompany], itemTeamMapping:true,
  }
})
afterEach(()=>{cleanup();vi.unstubAllGlobals()})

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

it('lists only people with access to the action item team',()=>{
  render(<MemoryRouter><TodoModal initial={null} companyId="source" team={[...people,...outsiders]} defaultOwnerId="a" defaultOwnerName="Owner A" onClose={()=>{}} onSaved={()=>{}}/></MemoryRouter>)
  const picker=screen.getByRole('group',{name:'Assignees'})
  expect(within(picker).getByRole('checkbox',{name:'Owner A'})).toBeTruthy()
  expect(within(picker).getByRole('checkbox',{name:'Owner B'})).toBeTruthy()
  expect(within(picker).queryByRole('checkbox',{name:'Other Team Person'})).toBeNull()
})

it('keeps an existing assignee visible after they leave the team roster',()=>{
  render(<MemoryRouter><TodoModal initial={{id:'t1',title:'Former member',description:'',ownerId:'gone',ownerName:'Former Member',assigneeIds:['gone'],assigneeNames:['Former Member'],status:'open',dueDate:'2099-01-01',personal:false,archivedAt:null,createdByName:'Owner A',completedAt:null,rev:2}} companyId="source" team={people} defaultOwnerId="a" defaultOwnerName="Owner A" onClose={()=>{}} onSaved={()=>{}}/></MemoryRouter>)
  const picker=screen.getByRole('group',{name:'Assignees'})
  expect((within(picker).getByRole('checkbox',{name:'Former Member'}) as HTMLInputElement).checked).toBe(true)
  expect(within(picker).queryByRole('checkbox',{name:'Other Team Person'})).toBeNull()
})

it('lists only private meeting attendees',async()=>{
  api.getMeetingOccurrence.mockResolvedValue({attendees:[{id:'a',name:'Owner A'},{id:'b',name:'Owner B'}]})
  render(<MemoryRouter><TodoModal initial={{id:'t1',title:'Private follow-up',description:'',ownerId:'a',ownerName:'Owner A',assigneeIds:['a'],assigneeNames:['Owner A'],status:'open',dueDate:'2099-01-01',personal:false,archivedAt:null,createdByName:'Owner A',completedAt:null,rev:2,meetingId:'meeting-1',occurrenceDate:'2026-12-28'}} companyId="source" team={[...people,...outsiders]} defaultOwnerId="a" defaultOwnerName="Owner A" onClose={()=>{}} onSaved={()=>{}}/></MemoryRouter>)
  const picker=await screen.findByRole('group',{name:'Assignees'})
  await waitFor(()=>expect(within(picker).getByRole('checkbox',{name:'Owner B'})).toBeTruthy())
  expect(within(picker).queryByRole('checkbox',{name:'Owner C'})).toBeNull()
  expect(within(picker).queryByRole('checkbox',{name:'Other Team Person'})).toBeNull()
  expect(screen.getByText(/invited to this meeting/)).toBeTruthy()
})

it('lists every assignee on the action item row',async()=>{
  api.getTodos.mockResolvedValue({rows:[{id:'t1',title:'Pair work',ownerId:'a',ownerName:'Owner A',assigneeIds:['a','b'],assigneeNames:['Owner A','Owner B'],status:'open',dueDate:'2099-01-01',personal:false,rev:1}]})
  render(<MemoryRouter><Todos/></MemoryRouter>)
  const row=await screen.findByRole('button',{name:'Pair work'})
  const owner=row.closest('.action-item-row')!.querySelector('.rowitem__owner')!
  expect(owner.textContent).toContain('Owner A')
  expect(owner.textContent).toContain('Owner B')
})

const sharedTodo:Todo = {
  id:'t1', title:'Shared follow-up', description:'Existing notes', ownerId:'b', ownerName:'Owner B',
  companyId:'source', assignedTeamIds:['source'], status:'open', dueDate:'2099-01-01',
  personal:false, archivedAt:null, createdByName:'Owner B', completedAt:null, rev:2, readOnly:true,
}

it('completes and reopens a shared action item from the standalone list',async()=>{
  const user=userEvent.setup()
  let row:Todo={...sharedTodo,canEditDueDate:true,canSetStatus:true}
  api.getTodos.mockImplementation(async()=>({rows:[row]}))
  const post=vi.fn(async (_url:string,request:RequestInit)=>{
    const body=JSON.parse(String(request.body))
    row={...row,status:body.status,completedAt:body.status==='done'?'2026-12-30T20:00:00Z':null,rev:row.rev+1}
    return new Response(JSON.stringify({ok:true,data:{id:row.id,status:row.status,completedAt:row.completedAt,rev:row.rev}}))
  })
  vi.stubGlobal('fetch',post)
  render(<MemoryRouter><Todos/></MemoryRouter>)
  await screen.findByRole('button',{name:'Mark "Shared follow-up" done'})
  await user.click(screen.getByRole('button',{name:'Show done'}))
  await user.click(screen.getByRole('button',{name:'Mark "Shared follow-up" done'}))
  const reopen=await screen.findByRole('button',{name:'Mark "Shared follow-up" not done'})
  expect(JSON.parse(String(post.mock.calls[0][1].body))).toEqual({action:'setTodoStatus',companyId:'source',id:'t1',status:'done',rev:2})
  await user.click(reopen)
  await screen.findByRole('button',{name:'Mark "Shared follow-up" done'})
  expect(JSON.parse(String(post.mock.calls[1][1].body))).toEqual({action:'setTodoStatus',companyId:'source',id:'t1',status:'open',rev:3})
  expect(api.saveTodo).not.toHaveBeenCalled()
})

it('keeps the completion checkbox locked for a view without status access',async()=>{
  api.getTodos.mockResolvedValue({rows:[{...sharedTodo,canEditDueDate:true}]})
  render(<MemoryRouter><Todos/></MemoryRouter>)
  const done=await screen.findByRole<HTMLButtonElement>('button',{name:'Mark "Shared follow-up" done'})
  expect(done.disabled).toBe(true)
})

it('shows the server error when completion fails',async()=>{
  const user=userEvent.setup()
  api.getTodos.mockResolvedValue({rows:[{...sharedTodo,canSetStatus:true}]})
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({ok:false,error:'STALE',detail:'This action item changed since you loaded it.'}))))
  render(<MemoryRouter><Todos/></MemoryRouter>)
  await user.click(await screen.findByRole('button',{name:'Mark "Shared follow-up" done'}))
  expect(await screen.findByText('This action item changed since you loaded it.')).toBeTruthy()
  expect(screen.getByRole('button',{name:'Mark "Shared follow-up" done'})).toBeTruthy()
})

it('lets a team member change only the due date of a shared action item',async()=>{
  const user=userEvent.setup()
  const firstRow={...sharedTodo, canEditDueDate:true}
  const dueDate='2099-01-08'
  api.getTodos.mockResolvedValue({rows:[firstRow]})
  api.setTodoDueDate.mockResolvedValue({dueDate,rev:3})
  render(<MemoryRouter><Todos/></MemoryRouter>)
  await user.click(await screen.findByRole('button',{name:'Shared follow-up'}))
  const editor=within(screen.getByRole('dialog',{name:'Action item details'}))
  const due=editor.getByLabelText('Due')
  const save=editor.getByRole<HTMLButtonElement>('button',{name:'Save due date'})
  expect(due.matches(':disabled')).toBe(false)
  expect(editor.getByLabelText('Action Item').matches(':disabled')).toBe(true)
  expect(editor.getByLabelText('Notes (optional)').matches(':disabled')).toBe(true)
  expect(editor.getByRole('checkbox',{name:'Owner B'}).matches(':disabled')).toBe(true)
  expect(save.disabled).toBe(true)

  fireEvent.change(due,{target:{value:dueDate}})
  api.getTodos.mockResolvedValue({rows:[{...firstRow,dueDate,rev:3}]})
  await user.click(save)
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull())
  expect(api.setTodoDueDate).toHaveBeenCalledWith({companyId:'source',id:'t1',rev:2,dueDate})
  expect(api.saveTodo).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button',{name:'Shared follow-up'}))
  expect((screen.getByLabelText('Due') as HTMLInputElement).value).toBe(dueDate)
})

it('leaves the due date disabled when the server grants view access only',()=>{
  render(<MemoryRouter><TodoModal initial={sharedTodo} companyId="source" team={people} defaultOwnerId="a" defaultOwnerName="Owner A" onClose={()=>{}} onSaved={()=>{}}/></MemoryRouter>)
  expect(screen.getByLabelText('Due').matches(':disabled')).toBe(true)
  expect(screen.queryByRole('button',{name:/^Save/})).toBeNull()
})
