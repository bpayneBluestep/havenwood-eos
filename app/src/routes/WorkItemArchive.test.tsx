// @vitest-environment jsdom
import {afterEach, expect, it, vi} from 'vitest'
import {cleanup, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {archiveWorkItem} from '../api'
import type {Headline, Issue, Todo} from '../api'
import {HeadlineForm} from './Headlines'
import {TodoModal} from './Todos'
import {IssueModal} from './Issues'

const state = vi.hoisted(() => ({manualItemArchive:true}))
vi.mock('../api',async()=>({...await vi.importActual('../api'),archiveWorkItem:vi.fn()}))
vi.mock('../state',()=>({useApp:()=>({...state,team:[],company:{id:'team',name:'Team'},companies:[{id:'team',name:'Team'}],me:{id:'person',name:'Test Person'}})}))
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.mocked(archiveWorkItem).mockReset();state.manualItemArchive=true})

const headline={id:'h',rev:3,body:'Sample headline',type:'customer'} as Headline
const todo={id:'t',rev:4,title:'Sample action item',status:'open'} as Todo
const issue={id:'i',rev:5,title:'Sample issue',term:'short',status:'open'} as Issue
const noop=()=>{}

it.each([
 ['headline','h',3,(done:()=>void)=><HeadlineForm initial={headline} companyId="team" onDone={done}/>],
 ['todo','t',4,(done:()=>void)=><TodoModal initial={todo} companyId="team" team={[]} defaultOwnerName="" defaultOwnerId="" onSaved={done} onClose={noop}/>],
 ['issue','i',5,(done:()=>void)=><IssueModal initial={issue} companyId="team" team={[]} term="short" defaultOwnerId="" onSaved={done} onClose={noop}/>],
] as const)('archives an existing %s from its editor after confirmation',async(type,id,rev,editor)=>{
 const confirm=vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
 vi.mocked(archiveWorkItem).mockResolvedValue({type,id,rev:rev+1,archivedAt:'2026-12-28'})
 const done=vi.fn()
 render(editor(done))
 const user=userEvent.setup()
 const button=screen.getByRole('button',{name:'Archive'})
 await user.click(button)
 expect(archiveWorkItem).not.toHaveBeenCalled()
 await user.click(button)
 expect(confirm).toHaveBeenCalledTimes(2)
 expect(archiveWorkItem).toHaveBeenCalledWith('team',type,id,rev)
 expect(done).toHaveBeenCalledOnce()
})

it('keeps the editor open after a stale archive request',async()=>{
 vi.spyOn(window,'confirm').mockReturnValue(true)
 vi.mocked(archiveWorkItem).mockRejectedValue(new Error('This item changed. Reopen it before archiving.'))
 const done=vi.fn()
 render(<HeadlineForm initial={headline} companyId="team" onDone={done}/>)
 await userEvent.click(screen.getByRole('button',{name:'Archive'}))
 expect(await screen.findByText('This item changed. Reopen it before archiving.')).toBeTruthy()
 expect(done).not.toHaveBeenCalled()
})

it('shows no Archive button for new items, read-only copies, or unsupported servers',()=>{
 const {rerender}=render(<HeadlineForm companyId="team" onDone={noop}/>)
 expect(screen.queryByRole('button',{name:'Archive'})).toBeNull()
 rerender(<HeadlineForm companyId="team" initial={{...headline,readOnly:true}} onDone={noop}/>)
 expect(screen.queryByRole('button',{name:'Archive'})).toBeNull()
 state.manualItemArchive=false
 rerender(<HeadlineForm companyId="team" initial={headline} onDone={noop}/>)
 expect(screen.queryByRole('button',{name:'Archive'})).toBeNull()
})
