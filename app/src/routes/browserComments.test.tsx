// @vitest-environment jsdom
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {act,cleanup,render,screen,within,waitFor,fireEvent} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {ApiError,type Issue,type Rock,type Measurable} from '../api'
const api=vi.hoisted(()=>({sendMeetingPresence:vi.fn(),markHeadlineRead:vi.fn(),saveMilestone:vi.fn(),getLiveMeetingDirectory:vi.fn(),getIssues:vi.fn(),saveIssue:vi.fn(),solveIssue:vi.fn(),getRocks:vi.fn(),getRocksBoard:vi.fn(),archiveRock:vi.fn(),moveRockQuarter:vi.fn(),saveRock:vi.fn(),saveScorecardSections:vi.fn(),getScorecard:vi.fn(),getMeetingScorecard:vi.fn(),saveMeasurable:vi.fn(),setScore:vi.fn(),getLiveSessions:vi.fn(),liveSessionAction:vi.fn(),getHeadlineCascadeTeams:vi.fn(),getHeadlines:vi.fn(),saveHeadline:vi.fn(),cascadeHeadline:vi.fn(),getTodos:vi.fn(),getMy90:vi.fn(),saveMeeting:vi.fn(),getL10:vi.fn(),getMeetings:vi.fn(),getMeetingTypes:vi.fn(),organizationMeetingTemplates:vi.fn(),saveOrganizationMeetingTemplates:vi.fn(),adminMeetingTypes:vi.fn(),adminSaveMeetingTypes:vi.fn()}))
const state=vi.hoisted(()=>({current:{} as any}))
vi.mock('../api',async()=>({...await vi.importActual('../api'),...api}))
vi.mock('../state',()=>({useApp:()=>state.current}))
import {fmtValue} from '../lib/ui'
import LiveMeetings from '../meetings/LiveMeetings'
import Todos from './Todos'
import Headlines,{HeadlineForm} from './Headlines'
import L10 from './L10'
import {MemoryRouter,NavLink,Route,Routes,useNavigate} from 'react-router-dom'
import Meetings,{MeetingForm} from './Meetings'
import My90 from './My90'
import MeetingTypesAdmin from '../meetings/MeetingTypesAdmin'
import {defaultMeetingTypes} from '../../../platform/meetingTypes'
import {defaultLiveSections} from '../../../platform/liveSessionModel'
import Issues,{IssuePriority,IssueModal} from './Issues'
import Rocks from './Rocks'
import Scorecard,{SectionsModal} from './Scorecard'
const people=[{id:'a',name:'Owner A'},{id:'b',name:'Owner B'}]
const company={id:'source',name:'Source team',settings:{scorecardCadences:['weekly'],fiscalYearStartMonth:1},periods:{quarter:'2026-Q4'}}
const baseIssue:Issue={archivedAt:null,createdByName:'Owner A',rank:1,solution:null,solvedAt:null,id:'one',title:'Zulu issue',description:'Example issue description',ownerId:'b',priority:5,term:'short',status:'open',rev:4,createdDate:'2026-11-11',linkedTodoIds:[]}
const rock:Rock={quarterKey:'2026-Q4',companyRock:false,dueDate:null,archivedAt:null,completedAt:null,rollUp:false,id:'rock',title:'Example Rock',ownerId:'a',ownerName:'Owner A',status:'on_track',rev:1,description:'Long Rock description',notes:[],milestones:[{id:'milestone',title:'Example milestone',ownerId:'a',done:false,dueDate:'2099-01-01',completedAt:null}]}
const measurable:Measurable={active:true,archivedAt:null,displayOrder:999,escalate:false,id:'measure',title:'Example measurable',ownerId:'a',ownerName:'Owner A',rev:2,group:'Admissions',cadence:'weekly',goal:{op:'gte',target:1,target2:null},valueType:'number',cells:[],sourceTeamId:'source',assignedTeamIds:['source'],sourceUrl:'https://example.com/report'}
const scorecardLayout={teamId:'source',rev:0,sections:['Admissions','Finance'],canManage:true}
beforeEach(()=>{
 vi.clearAllMocks();api.getHeadlineCascadeTeams.mockResolvedValue({rows:[{id:"source",name:"Source team"},{id:"second",name:"Second team"}]});api.sendMeetingPresence.mockResolvedValue({})
 api.saveMilestone.mockResolvedValue({});api.getLiveMeetingDirectory.mockResolvedValue({rows:[]})
 api.getHeadlines.mockResolvedValue({rows:[]});api.getTodos.mockResolvedValue({rows:[]})
 api.saveMeeting.mockResolvedValue({id:'created'});api.getMy90.mockResolvedValue({todos:[],rocks:[],milestones:[],measurables:[]});api.getMeetings.mockResolvedValue({rows:[]});api.getMeetingTypes.mockResolvedValue({rev:0,types:defaultMeetingTypes()});api.adminMeetingTypes.mockResolvedValue({rev:0,types:defaultMeetingTypes()});api.adminSaveMeetingTypes.mockImplementation(async(_team,catalog)=>({...catalog,rev:catalog.rev+1}));const templates=defaultMeetingTypes();api.organizationMeetingTemplates.mockResolvedValue({rev:0,templateRev:0,types:templates,defaults:{rev:0,templateByType:Object.fromEntries(templates.map(type=>[type.id,type.templateId||type.id]))}});api.saveOrganizationMeetingTemplates.mockImplementation(async(catalog:any)=>({...catalog,rev:catalog.rev+1,templateRev:catalog.templateRev+1}))
 state.current={company,team:people,me:{id:'a',name:'Owner A'},nameOf:(id:string)=>people.find(person=>person.id===id)?.name || '',companies:[company,{id:'second',name:'Second team',settings:{scorecardCadences:['weekly']},periods:{quarter:'2026-Q4'}}],scorecardEditing:true,milestoneWorkflow:false,meetingWorkflow:false}
 api.getIssues.mockResolvedValue({rows:[baseIssue,{...baseIssue,id:'two',title:'Alpha issue',ownerId:'a',createdDate:'2026-11-10'}]})
 api.getRocks.mockResolvedValue({rows:[rock],counts:{companies:1}})
 api.getScorecard.mockResolvedValue({rows:[measurable,{...measurable,id:'measure2',title:'Second measure',group:'Finance'}],cadence:'weekly',sectionLayout:scorecardLayout,periods:['2026-11-09'],currentPeriod:'2026-11-09'})
 api.getL10.mockResolvedValue({agenda:['Segue','Scorecard','Rock review','Headlines','Action Items','Issues','Conclusion'].map(label=>({label,minutes:5})),scorecard:{rows:[],periods:[]},rocks:[],headlines:[],todos:{rows:[],completed:0,total:0,pct:null,target:.9},issues:[]});
 api.setScore.mockResolvedValue({});api.saveIssue.mockResolvedValue({});api.saveRock.mockResolvedValue({});api.saveMeasurable.mockResolvedValue({});api.saveScorecardSections.mockResolvedValue({})
})
afterEach(cleanup)
describe('issue browser comments',()=>{
 it('shows the three Issue, Discuss, and Solve instructions in the meeting view',()=>{
  render(<Issues embedded initialRows={[]}/>)
  expect(screen.getByText('Issue: Identify the root issue')).toBeTruthy()
  expect(screen.getByText('Discuss: Discuss who should be responsible and what should be done')).toBeTruthy()
  expect(screen.getByText('Solve: Assign an action item with a clear objective and deadline')).toBeTruthy()
  expect(screen.queryByText(/Drag to reorder\. Select a sort button/)).toBeNull()
 })
 it('edits text in the row and saves with the original revision',async()=>{
  render(<Issues/>);const user=userEvent.setup();await screen.findByRole('button',{name:'Edit issue Zulu issue'});await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit inline'}))
  expect(screen.queryByRole('dialog')).toBeNull()
  const form=screen.getByRole('form',{name:'Edit issue inline'})
  await user.clear(within(form).getByLabelText('Issue title'));await user.type(within(form).getByLabelText('Issue title'),'Updated issue')
  await user.clear(within(form).getByLabelText('Issue notes'));await user.type(within(form).getByLabelText('Issue notes'),'Updated notes')
  await user.click(within(form).getByRole('button',{name:'Save issue'}))
  await waitFor(()=>expect(api.saveIssue).toHaveBeenCalledWith(expect.objectContaining({id:'one',title:'Updated issue',description:'Updated notes',rev:4})))
 })
 it('retains entered text if save fails',async()=>{
  api.saveIssue.mockRejectedValue(new Error('Example conflict'))
  render(<Issues/>);const user=userEvent.setup();await screen.findByRole('button',{name:'Edit issue Zulu issue'});await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit inline'}))
  await user.type(screen.getByLabelText('Issue title'),' changed');await user.click(screen.getByRole('button',{name:'Save issue'}))
  await screen.findByText('Example conflict');expect((screen.getByLabelText('Issue title') as HTMLInputElement).value).toBe('Zulu issue changed')
 })
 it('cancels inline editing without a write',async()=>{
  render(<Issues/>);const user=userEvent.setup();await screen.findByRole('button',{name:'Edit issue Zulu issue'});await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit inline'}));await user.click(screen.getByRole('button',{name:'Cancel'}));expect(api.saveIssue).not.toHaveBeenCalled();expect(screen.queryByRole('form')).toBeNull()
 })
 it('puts details in the action column and uses the Solved label',async()=>{
  render(<Issues/>);await screen.findByRole('button',{name:'Edit issue Zulu issue'});const details=screen.getAllByRole('button',{name:'Show details'})[0];expect(details.closest('.issue-actions')).not.toBeNull();expect(screen.getAllByRole('button',{name:'Solved'})).toHaveLength(2);expect(screen.getByText('Issue: Identify the root issue')).toBeTruthy()
 })
 it('filters by person and reverses name and creation-date sorting with buttons',async()=>{
  render(<Issues/>);await screen.findByRole('button',{name:'Edit issue Zulu issue'});const user=userEvent.setup();const controls=within(within(screen.getByRole('region',{name:'New issues'})).getByRole('group',{name:'Sort issues'}));expect(controls.getAllByRole('button')).toHaveLength(3);expect(controls.queryByRole('combobox')).toBeNull()
  await user.click(controls.getByRole('button',{name:'Name'}));expect(screen.getAllByRole('button',{name:/Edit issue/})[0].textContent).toBe('Alpha issue');await user.click(controls.getByRole('button',{name:'Name'}));expect(screen.getAllByRole('button',{name:/Edit issue/})[0].textContent).toBe('Zulu issue')
  await user.click(controls.getByRole('button',{name:'Date'}));expect(screen.getAllByRole('button',{name:/Edit issue/})[0].textContent).toBe('Zulu issue');await user.click(controls.getByRole('button',{name:'Date'}));expect(screen.getAllByRole('button',{name:/Edit issue/})[0].textContent).toBe('Alpha issue')
  await user.selectOptions(within(screen.getByRole('region',{name:'New issues'})).getByLabelText('Person'),'a');expect(screen.queryByRole('button',{name:'Edit issue Zulu issue'})).toBeNull()
 })
 it('defaults to highest importance and reverses to lowest first',async()=>{
  api.getIssues.mockResolvedValue({rows:[{...baseIssue,id:'low',title:'Low importance',priority:1},baseIssue,{...baseIssue,id:'none',title:'Unranked issue',priority:null}]});render(<Issues/>);await screen.findByRole('button',{name:'Edit issue Zulu issue'});const user=userEvent.setup();const controls=within(within(screen.getByRole('region',{name:'New issues'})).getByRole('group',{name:'Sort issues'}));expect(screen.getAllByRole('button',{name:/Edit issue/}).map(button=>button.textContent)).toEqual(['Zulu issue','Low importance','Unranked issue']);await user.click(controls.getByRole('button',{name:'Importance'}));expect(screen.getAllByRole('button',{name:/Edit issue/}).map(button=>button.textContent)).toEqual(['Low importance','Zulu issue','Unranked issue']);await user.click(controls.getByRole('button',{name:'Importance'}));expect(screen.getAllByRole('button',{name:/Edit issue/}).map(button=>button.textContent)).toEqual(['Zulu issue','Low importance','Unranked issue']);expect(controls.getByRole('button',{name:'Importance'}).getAttribute('aria-pressed')).toBe('true');expect(controls.getByRole('button',{name:'Name'}).getAttribute('aria-pressed')).toBe('false')
 })
 it('keeps read-only issues locked',async()=>{
  api.getIssues.mockResolvedValue({rows:[{...baseIssue,readOnly:true}]});render(<Issues/>);await screen.findByText('Zulu issue');expect(screen.getByText('Read only')).toBeTruthy();expect(screen.queryByRole('button',{name:'Edit issue Zulu issue'})).toBeNull();expect(screen.queryByRole('button',{name:'Solved'})).toBeNull()
 })
 it('ranks and solves a shared issue when the original meeting is editable',async()=>{
  const issue:Issue={...baseIssue,title:'Shared proposal',meetingId:'private-meeting',occurrenceDate:'2026-12-23',assignedTeamIds:['source']}
  api.getIssues.mockResolvedValue({rows:[issue]})
  api.saveIssue.mockImplementationOnce(async()=> {
   api.getIssues.mockResolvedValue({rows:[{...issue,priority:4,rev:5}]})
   return {...issue,priority:4,rev:5}
  })
  api.solveIssue.mockImplementationOnce(async()=> {
   api.getIssues.mockResolvedValue({rows:[]})
   return {...issue,status:'solved',rev:6}
  })
  render(<Issues/>)
  const user=userEvent.setup()
  await user.selectOptions(await screen.findByRole('combobox',{name:'Ranking for Shared proposal'}),'4')
  expect(api.saveIssue).toHaveBeenCalledWith({companyId:'source',id:issue.id,title:issue.title,rev:4,priority:4})
  await waitFor(()=>expect(api.getIssues).toHaveBeenCalledTimes(2))
  await user.click(screen.getByRole('button',{name:'Solved'}))
  const dialog=within(screen.getByRole('dialog',{name:'Solve this issue'}))
  await user.click(dialog.getByRole('checkbox',{name:/Create a linked To-Do/}))
  await user.type(dialog.getByLabelText('Shared proposal'),'Review the budget annually.')
  await user.click(dialog.getByRole('button',{name:'Mark solved'}))
  expect(api.solveIssue).toHaveBeenCalledWith(issue.id,'Review the budget annually.',5)
  await waitFor(()=>expect(screen.queryByRole('button',{name:'Edit issue Shared proposal'})).toBeNull())
 })
})
describe('Rock browser comments',()=>{
 it('defaults a new milestone to the Rock owner and allows reassignment',async()=>{
  const assigned = {...rock.milestones[0],ownerId:'',ownerName:''}
  let current = {...rock,companyId:'source',milestones:[assigned]}
  api.getRocks.mockImplementation(async()=>({rows:[current],counts:{companies:1}}))
  api.saveMilestone.mockImplementation(async(_id,patch)=>{
   const milestones=patch.id
    ? current.milestones.map(m=>m.id===patch.id?{...m,...patch}:m)
    : [...current.milestones,{...assigned,...patch,id:'new-milestone'}]
   current={...current,rev:current.rev+1,milestones}
   return current
  })
  const user=userEvent.setup()
  render(<MemoryRouter><Rocks/></MemoryRouter>)
  await user.click(await screen.findByRole('button',{name:'Show milestones'}))
  const milestone=screen.getByRole('button',{name:'Edit milestone Example milestone'}).closest<HTMLElement>('.ms')!
  expect(within(milestone).getByLabelText('Owner A').textContent).toBe('OA')
  await user.click(screen.getByRole('button',{name:'+ Milestone'}))
  expect(screen.getByRole<HTMLSelectElement>('combobox',{name:'Milestone owner'}).selectedOptions[0].text).toBe('Rock owner (Owner A)')
  await user.type(screen.getByPlaceholderText('Milestone'),'New milestone')
  await user.click(screen.getByRole('button',{name:'Add'}))
  expect(api.saveMilestone).toHaveBeenCalledWith('rock',expect.objectContaining({title:'New milestone',ownerId:''}),1)

  await user.click(await screen.findByRole('button',{name:'Edit milestone New milestone'}))
  const dialog=within(screen.getByRole('dialog',{name:'Edit milestone'}))
  await user.selectOptions(dialog.getByRole('combobox',{name:'Milestone owner'}),'b')
  await user.click(dialog.getByRole('button',{name:'Save milestone'}))
  const newMilestone=screen.getByRole('button',{name:'Edit milestone New milestone'}).closest<HTMLElement>('.ms')!
  expect((await within(newMilestone).findByLabelText('Owner B')).textContent).toBe('OB')
  expect(api.saveMilestone).toHaveBeenLastCalledWith('rock',expect.objectContaining({id:'new-milestone',ownerId:'b'}),2)
 })
 it('moves a Rock by dropping it on an empty quarter and shows it there after reloading',async()=>{
  const card = {...rock,companyId:'source',dueDate:'2026-12-15'}
  const moved = {...card,quarterKey:'2027-Q1',dueDate:'2027-03-31',rev:3}
  api.getRocks.mockResolvedValueOnce({rows:[card],counts:{companies:1}})
    .mockResolvedValueOnce({rows:[moved],counts:{companies:1}})
  api.moveRockQuarter.mockResolvedValueOnce({id:card.id,quarterKey:moved.quarterKey,rev:2})
  api.saveRock.mockResolvedValueOnce({...moved,rev:3})
  const user=userEvent.setup()
  const board=render(<MemoryRouter><Rocks/></MemoryRouter>)
  await user.click(screen.getByRole('button',{name:'Planning board'}))
  const title=await screen.findByText(card.title)
  const source=title.closest('.planning-board__rock')!
  const destination=screen.getByRole('region',{name:'2027-Q1'})
  const dataTransfer={setData:vi.fn(),effectAllowed:'',dropEffect:''}
  fireEvent.dragStart(source,{dataTransfer})
  expect(fireEvent.dragOver(destination,{dataTransfer})).toBe(false)
  fireEvent.drop(destination,{dataTransfer})
  await within(destination).findByText(card.title)
  expect(api.moveRockQuarter).toHaveBeenCalledWith('source','source','rock','2027-Q1',1)
  await waitFor(()=>expect(api.saveRock).toHaveBeenCalledWith(expect.objectContaining({
   id:'rock',
   rev:2,
   dueDate:'2027-03-31',
  })))
  expect(within(destination).getByText('2027-03-31')).toBeTruthy()
  expect(within(screen.getByRole('region',{name:'2026-Q4'})).queryByText(card.title)).toBeNull()
  board.unmount()

  render(<MemoryRouter><Rocks/></MemoryRouter>)
  await user.click(screen.getByRole('button',{name:'Planning board'}))
  await within(await screen.findByRole('region',{name:'2027-Q1'})).findByText(card.title)
 })
 it('offers the move menu only for editable Rocks and shows a failed move without changing columns',async()=>{
  const card = {...rock,companyId:'source'}
  const readOnly = {...card,id:'locked',title:'Read-only Rock',readOnly:true}
  api.getRocks.mockResolvedValueOnce({rows:[card,readOnly],counts:{companies:1}})
  api.moveRockQuarter.mockRejectedValueOnce(new Error('This Rock changed. Refresh the board before moving it.'))
  const user=userEvent.setup()
  render(<MemoryRouter><Rocks/></MemoryRouter>)
  await user.click(screen.getByRole('button',{name:'Planning board'}))
  const origin=await screen.findByRole('region',{name:'2026-Q4'})
  expect(within(origin).getByText(readOnly.title).closest('.planning-board__rock')?.getAttribute('draggable')).toBe('false')
  expect(screen.queryByRole('button',{name:`Actions for ${readOnly.title}`})).toBeNull()
  await user.click(screen.getByRole('button',{name:`Actions for ${card.title}`}))
  await user.click(screen.getByRole('button',{name:'Move to quarter'}))
  const modal=screen.getByRole('dialog',{name:`Move ${card.title}`})
  await user.selectOptions(within(modal).getByLabelText('Destination quarter'),'2027-Q1')
  await user.click(within(modal).getByRole('button',{name:'Move Rock'}))
  expect((await within(modal).findByRole('alert')).textContent).toContain('This Rock changed.')
  expect(within(origin).getByText(card.title)).toBeTruthy()
 })
 it('saves an edited Rock quarter from the modal without requiring a due-date change',async()=>{
  const card={...rock,companyId:'source',dueDate:'2026-12-31',milestones:[{id:'milestone',title:'Example milestone',ownerId:'a',done:false,dueDate:'2099-01-01',completedAt:null}]}
  api.getRocks.mockResolvedValue({rows:[card],counts:{companies:1}})
  api.saveRock.mockResolvedValueOnce({...card,quarterKey:'2027-Q1',rev:2})
  const user=userEvent.setup()
  render(<MemoryRouter><Rocks/></MemoryRouter>)
  await user.click(await screen.findByRole('button',{name:'Edit rock Example Rock'}))
  const dialog=screen.getByRole('dialog',{name:'Edit rock'})
  const quarter=within(dialog).getByLabelText('Quarter') as HTMLInputElement
  expect(quarter.value).toBe('2026-Q4')
  await user.clear(quarter)
  await user.type(quarter,'2027-Q1')
  await user.click(within(dialog).getByRole('button',{name:'Save'}))
  await waitFor(()=>expect(api.saveRock).toHaveBeenCalledWith(expect.objectContaining({
   id:'rock',
   dueDate:'2026-12-31',
   quarterKey:'2027-Q1',
   rev:1,
  })))
 })
 it('places a mapped Rock in the destination display quarter after a board move',async()=>{
  const card={...rock,companyId:'source',quarterKey:'2026-Q3',displayQuarterKey:'2026-Q4',dueDate:'2026-09-30'}
  api.getRocks.mockResolvedValueOnce({rows:[card],counts:{companies:1}})
  api.moveRockQuarter.mockResolvedValueOnce({id:card.id,quarterKey:'2026-Q4',displayQuarterKey:'2027-Q1',rev:2})
  api.saveRock.mockResolvedValueOnce({...card,quarterKey:'2026-Q4',displayQuarterKey:'2027-Q1',dueDate:'2027-03-31',rev:3})
  const user=userEvent.setup()
  render(<MemoryRouter><Rocks/></MemoryRouter>)
  await user.click(screen.getByRole('button',{name:'Planning board'}))
  const title=await screen.findByText(card.title)
  const source=title.closest('.planning-board__rock')!
  const destination=screen.getByRole('region',{name:'2027-Q1'})
  const dataTransfer={setData:vi.fn(),effectAllowed:'',dropEffect:''}
  fireEvent.dragStart(source,{dataTransfer})
  fireEvent.drop(destination,{dataTransfer})
  await within(destination).findByText(card.title)
  await waitFor(()=>expect(api.saveRock).toHaveBeenCalledWith(expect.objectContaining({dueDate:'2027-03-31',rev:2})))
  expect(within(destination).getByText('2027-03-31')).toBeTruthy()
  expect(within(screen.getByRole('region',{name:'2026-Q4'})).queryByText(card.title)).toBeNull()
 })
 it('sets the Rock due date to the destination quarter end when moved from the board menu',async()=>{
  const card={...rock,companyId:'source',dueDate:'2026-11-01'}
  api.getRocks.mockResolvedValueOnce({rows:[card],counts:{companies:1}})
  api.moveRockQuarter.mockResolvedValueOnce({id:card.id,quarterKey:'2027-Q2',rev:2})
  api.saveRock.mockResolvedValueOnce({...card,quarterKey:'2027-Q2',dueDate:'2027-06-30',rev:3})
  const user=userEvent.setup()
  render(<MemoryRouter><Rocks/></MemoryRouter>)
  await user.click(screen.getByRole('button',{name:'Planning board'}))
  await user.click(await screen.findByRole('button',{name:`Actions for ${card.title}`}))
  await user.click(screen.getByRole('button',{name:'Move to quarter'}))
  const modal=screen.getByRole('dialog',{name:`Move ${card.title}`})
  await user.selectOptions(within(modal).getByLabelText('Destination quarter'),'2027-Q2')
  await user.click(within(modal).getByRole('button',{name:'Move Rock'}))
  await within(await screen.findByRole('region',{name:'2027-Q2'})).findByText(card.title)
  expect(api.moveRockQuarter).toHaveBeenCalledWith('source','source','rock','2027-Q2',1)
  await waitFor(()=>expect(api.saveRock).toHaveBeenCalledWith(expect.objectContaining({
   id:'rock',
   dueDate:'2027-06-30',
   rev:2,
  })))
  expect(within(screen.getByRole('region',{name:'2027-Q2'})).getByText('2027-06-30')).toBeTruthy()
 })
 it('archives a Rock only after confirmation and links to the selected team archive',async()=>{
  state.current.me=people[1]
  api.getRocks.mockResolvedValueOnce({rows:[{...rock,companyId:'source',canArchive:true}],counts:{companies:1}})
    .mockResolvedValueOnce({rows:[],counts:{companies:1}})
  api.archiveRock.mockResolvedValueOnce({...rock,archivedAt:'2026-12-16'})
  const user=userEvent.setup()
  render(<MemoryRouter><Rocks/></MemoryRouter>)
  expect(screen.getByRole('link',{name:'Archived Rocks'}).getAttribute('href')).toBe('/archive?team=source&type=rock')
  await user.click(await screen.findByRole('button',{name:'Row actions'}))
  await user.click(screen.getByRole('button',{name:'Archive Rock'}))
  const dialog=screen.getByRole('dialog',{name:'Archive Rock'})
  expect(api.archiveRock).not.toHaveBeenCalled()
  await user.click(within(dialog).getByRole('button',{name:'Archive Rock'}))
  await waitFor(()=>expect(api.archiveRock).toHaveBeenCalledWith('source','rock',1))
  await screen.findByText('No unarchived Rocks')
 })
 it('shows Rocks from past and future quarters in both views using one read',async()=>{
  api.getRocks.mockResolvedValueOnce({
   rows:[
    {...rock,id:'past',title:'Past Rock',quarterKey:'2025-Q2'},
    rock,
    {...rock,id:'future',title:'Future Rock',quarterKey:'2027-Q3',displayQuarterKey:'2027-Q4'},
    {...rock,id:'unscheduled',title:'Unscheduled Rock',quarterKey:''},
   ],
   counts:{companies:1},
  })
  const user=userEvent.setup()
  render(<MemoryRouter><Rocks/></MemoryRouter>)
  await screen.findByRole('button',{name:'Edit rock Future Rock'})
  expect(screen.getByRole('button',{name:'Edit rock Past Rock'})).toBeTruthy()
  expect(screen.getByText('2027-Q4')).toBeTruthy()
  expect(api.getRocks).toHaveBeenCalledWith('source','*',false,'own')
  await user.click(screen.getByRole('button',{name:'Planning board'}))
  expect(within(screen.getByRole('heading',{name:'2027-Q4'}).closest('.card')!).getByText('Future Rock')).toBeTruthy()
  expect(within(screen.getByRole('heading',{name:'No quarter'}).closest('.card')!).getByText('Unscheduled Rock')).toBeTruthy()
  expect(api.getRocks).toHaveBeenCalledTimes(1)
  expect(api.getRocksBoard).not.toHaveBeenCalled()
 })
 it('omits the archive action without server permission',async()=>{
  const user=userEvent.setup()
  render(<MemoryRouter><Rocks/></MemoryRouter>)
  await user.click(await screen.findByRole('button',{name:'Row actions'}))
  expect(screen.queryByRole('button',{name:'Archive Rock'})).toBeNull()
 })

 it('starts milestones and descriptions collapsed',async()=>{
  render(<MemoryRouter><Rocks/></MemoryRouter>);await screen.findByRole('button',{name:'Edit rock Example Rock'});expect(screen.queryByText('Example milestone')).toBeNull();const user=userEvent.setup();await user.click(screen.getByRole('button',{name:'Show milestones'}));expect(screen.getByText('Example milestone')).toBeTruthy();const description=screen.getByText('Long Rock description');expect(description.hidden).toBe(true);await user.click(screen.getByRole('button',{name:'Show description'}));expect(description.hidden).toBe(false)
 })
 it('opens the text editor from the title',async()=>{
  render(<MemoryRouter><Rocks/></MemoryRouter>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Edit rock Example Rock'}));expect(screen.getByRole('dialog',{name:'Edit rock'})).toBeTruthy()
 })
})
describe('scorecard browser comments',()=>{
 it('shows a safe source link and accessible team checkboxes',async()=>{
  render(<Scorecard/>);await screen.findByText('Example measurable');const link=screen.getByRole('link',{name:'Source material for Example measurable'});expect(link.getAttribute('href')).toBe('https://example.com/report');expect(link.getAttribute('rel')).toContain('noopener')
  const user=userEvent.setup();await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit measurable'}));expect((screen.getByRole('checkbox',{name:'Source team (source team)'}) as HTMLInputElement).disabled).toBe(true)
  await user.click(screen.getByRole('checkbox',{name:'Second team'}));await user.clear(screen.getByLabelText(/Source material link/));await user.type(screen.getByLabelText(/Source material link/),'https://example.com/new')
  await user.click(screen.getByRole('button',{name:'Save'}));await waitFor(()=>expect(api.saveMeasurable).toHaveBeenCalledWith(expect.objectContaining({sourceUrl:'https://example.com/new',assignedTeamIds:['source','second'],rev:2})))
 })
 it('assigns one measurable to one-on-one meetings on several teams',async()=>{
  api.getMeetings.mockImplementation(async(teamId:string)=>({rows:teamId==='source'?[{id:'meeting-a',title:'One-on-one',meetingTypeId:'one-on-one',recurrence:{start:'2026-12-08'}}]:[{id:'meeting-b',title:'One-on-one',meetingTypeId:'one-on-one',recurrence:{start:'2026-12-09'}}]}))
  render(<Scorecard/>);const user=userEvent.setup();await screen.findByText('Example measurable');await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit measurable'}))
  const sourceChoices=screen.getByRole('checkbox',{name:'Source team (source team)'}).closest('.team-assignments__team')!
  const secondChoices=screen.getByRole('checkbox',{name:'Second team'}).closest('.team-assignments__team')!
  await user.click(await within(sourceChoices as HTMLElement).findByText('One-on-one meetings (0 of 1 selected)'))
  await user.click(within(sourceChoices as HTMLElement).getByRole('checkbox',{name:'One-on-one · 2026-12-08'}))
  await user.click(within(secondChoices as HTMLElement).getByText('One-on-one meetings (0 of 1 selected)'))
  await user.click(within(secondChoices as HTMLElement).getByRole('checkbox',{name:'One-on-one · 2026-12-09'}))
  expect((screen.getByRole('checkbox',{name:'Second team'}) as HTMLInputElement).checked).toBe(true)
  await user.click(screen.getByRole('button',{name:'Save'}))
  await waitFor(()=>expect(api.saveMeasurable).toHaveBeenCalledWith(expect.objectContaining({id:'measure',assignedTeamIds:['source','second'],assignedMeetingIds:['meeting-a','meeting-b']})))
 })
 it('groups same-name meetings on one date and saves every record in the group',async()=>{
  api.getMeetings.mockImplementation(async(teamId:string)=>({rows:teamId==='source'?[{id:'first',title:'One-on-one',meetingTypeId:'one-on-one',recurrence:{start:'2026-12-01'}},{id:'duplicate',title:'One-on-one',meetingTypeId:'one-on-one',recurrence:{start:'2026-12-01'}},{id:'second',title:'One-on-one',meetingTypeId:'one-on-one',recurrence:{start:'2026-12-08'}}]:[]}))
  render(<Scorecard/>);const user=userEvent.setup();await screen.findByText('Example measurable');await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit measurable'}))
  const sourceChoices=screen.getByRole('checkbox',{name:'Source team (source team)'}).closest('.team-assignments__team')!
  await user.click(await within(sourceChoices as HTMLElement).findByText('One-on-one meetings (0 of 2 selected)'))
  expect(within(sourceChoices as HTMLElement).getByRole('checkbox',{name:'One-on-one · 2026-12-01 (2 meetings)'})).toBeTruthy()
  expect(within(sourceChoices as HTMLElement).getByRole('checkbox',{name:'One-on-one · 2026-12-08'})).toBeTruthy()
  await user.click(within(sourceChoices as HTMLElement).getByRole('checkbox',{name:'One-on-one · 2026-12-01 (2 meetings)'}))
  await user.click(screen.getByRole('button',{name:'Save'}))
  await waitFor(()=>expect(api.saveMeasurable).toHaveBeenCalledWith(expect.objectContaining({assignedMeetingIds:['first','duplicate']})))
 })
 it('writes a shared score using the source calendar key',async()=>{
  api.getScorecard.mockResolvedValue({rows:[{...measurable,cells:[{periodKey:'2026-11-09',scorePeriodKey:'2026-W46',value:12,status:'green',goal:measurable.goal,enteredBy:'a',at:''}]}],periods:['2026-11-09'],currentPeriod:'2026-11-09'});render(<Scorecard/>);const input=await screen.findByRole('spinbutton');fireEvent.change(input,{target:{value:'22'}});fireEvent.blur(input);await waitFor(()=>expect(api.setScore).toHaveBeenCalledWith('measure','2026-W46',22))
 })
 it('keeps definition controls unavailable to assigned-team-only viewers',async()=>{
  api.getScorecard.mockResolvedValue({rows:[{...measurable,readOnly:true}],periods:['2026-11-09'],currentPeriod:'2026-11-09'});render(<Scorecard/>);await screen.findByText('Example measurable');expect(screen.queryByRole('button',{name:'Row actions'})).toBeNull();expect(screen.getByText('Shared')).toBeTruthy()
 })
 it('reorders and renames sections with all row revisions',async()=>{
  render(<SectionsModal layout={scorecardLayout} rows={[measurable,{...measurable,id:'second',title:'Budget',group:'Finance',rev:3}]} companyId="source" cadence="weekly" onClose={()=>{}} onSaved={()=>{}}/>);const user=userEvent.setup();await user.click(screen.getByRole('button',{name:'Move Finance up'}));await user.clear(screen.getByLabelText('Section name for Finance'));await user.type(screen.getByLabelText('Section name for Finance'),'Operations');await user.click(screen.getByRole('button',{name:'Save sections'}));await waitFor(()=>expect(api.saveScorecardSections).toHaveBeenCalledWith({companyId:'source',cadence:'weekly',layoutRev:0,sections:['Operations','Admissions'],placements:[{id:'measure',group:'Admissions'},{id:'second',group:'Operations'}],revisions:[{id:'measure',rev:2},{id:'second',rev:3}]}))
 })
 it('retains section edits after a conflict',async()=>{
  api.saveScorecardSections.mockRejectedValue(new Error('Reload the scorecard'))
  render(<SectionsModal layout={scorecardLayout} rows={[measurable]} companyId="source" cadence="weekly" onClose={()=>{}} onSaved={()=>{}}/>);fireEvent.change(screen.getByLabelText('Section name for Admissions'),{target:{value:'Updated section'}});fireEvent.click(screen.getByRole('button',{name:'Save sections'}));await screen.findByText('Reload the scorecard');expect((screen.getByLabelText('Section name for Admissions') as HTMLInputElement).value).toBe('Updated section')
 })
 it('lets an admin add a section before the first measurable and displays the empty section',async()=>{
  const emptyScorecard={cadence:'weekly',rows:[],periods:[],currentPeriod:'',sectionLayout:{...scorecardLayout,sections:[]}}
  api.getScorecard.mockResolvedValueOnce(emptyScorecard).mockResolvedValue({...emptyScorecard,sectionLayout:{...scorecardLayout,rev:1,sections:['Quality']}})
  render(<Scorecard/>)
  const user=userEvent.setup()
  await user.click(await screen.findByRole('button',{name:'Manage sections'}))
  await user.click(screen.getByRole('button',{name:'+ Section'}))
  await user.type(screen.getByLabelText('Section name for new section'),'Quality')
  await user.click(screen.getByRole('button',{name:'Save sections'}))
  expect(await screen.findByRole('button',{name:'Quality'})).toBeTruthy()
  expect(api.saveScorecardSections).toHaveBeenCalledWith({
    companyId:'source',cadence:'weekly',layoutRev:0,sections:['Quality'],placements:[],revisions:[],
  })
 })
 it('moves a shared measurable in its display team without editing the measurable definition',async()=>{
  const layout={...scorecardLayout,rev:2}
  api.getScorecard.mockResolvedValue({rows:[{...measurable,readOnly:true,sourceTeamId:'second'}],cadence:'weekly',sectionLayout:layout,periods:[],currentPeriod:''})
  render(<Scorecard/>)
  const user=userEvent.setup()
  await user.click(await screen.findByRole('button',{name:'Manage sections'}))
  await user.selectOptions(screen.getByLabelText('Section for Example measurable'),screen.getByRole('option',{name:'Finance'}))
  await user.click(screen.getByRole('button',{name:'Save sections'}))
  await waitFor(()=>expect(api.saveScorecardSections).toHaveBeenCalledWith(expect.objectContaining({
    companyId:'source',layoutRev:2,placements:[{id:measurable.id,group:'Finance'}],
  })))
  expect(api.saveMeasurable).not.toHaveBeenCalled()
 })
 it('uses the selected team permission even when the caller administers another team',async()=>{
  state.current.me.isTeamAdmin=true
  api.getScorecard.mockResolvedValue({rows:[measurable],cadence:'weekly',sectionLayout:{...scorecardLayout,canManage:false},periods:[],currentPeriod:''})
  render(<Scorecard/>)
  await screen.findByText('Admissions')
  expect(screen.queryByRole('button',{name:'Manage sections'})).toBeNull()
  expect(screen.queryByRole('button',{name:'Admissions'})).toBeNull()
 })
 it('loads the complete team Scorecard when managing sections from a filtered one-on-one',async()=>{
  api.getMeetingScorecard.mockResolvedValue({rows:[measurable],cadence:'weekly',sectionLayout:scorecardLayout,periods:[],currentPeriod:''})
  render(<Scorecard embedded meetingId="private-meeting" meetingDate="2026-12-29"/>)
  const user=userEvent.setup()
  await user.click(await screen.findByRole('button',{name:'Manage sections'}))
  const dialog=await screen.findByRole('dialog',{name:'Manage scorecard sections'})
  expect(within(dialog).getByLabelText('Section for Second measure')).toBeTruthy()
  expect(api.getScorecard).toHaveBeenCalledWith('source','weekly',13)
 })
})

describe('shared meeting scorecard display',()=>{
 it('formats numbers, dollars, percentages and real zero without rescaling',()=>{
  expect(fmtValue(1282)).toBe('1,282');expect(fmtValue(1234.56,'currency')).toBe('$1,234.56');expect(fmtValue(-1234.56,'currency')).toBe('-$1,234.56');expect(fmtValue(.30,'percent')).toBe('0.3%');expect(fmtValue(100,'percent')).toBe('100%');expect(fmtValue(0)).toBe('0');expect(fmtValue(null)).toBe('')
 })
 it('uses the same grouped, editable scorecard inside a meeting',async()=>{
  render(<L10 embedded section="scorecard"/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Admissions'}));expect(screen.getByRole('dialog',{name:'Manage scorecard sections'})).toBeTruthy();expect(document.activeElement).toBe(screen.getByLabelText('Section name for Admissions'))
  await user.clear(screen.getByLabelText('Section name for Admissions'));await user.type(screen.getByLabelText('Section name for Admissions'),'Intake');await user.click(screen.getByRole('button',{name:'Save sections'}));await waitFor(()=>expect(api.saveScorecardSections).toHaveBeenCalledWith(expect.objectContaining({companyId:'source',cadence:'weekly',sections:expect.arrayContaining(['Intake'])})))
 })
 it('saves the selected number display from the measurable title editor',async()=>{
  render(<Scorecard/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Example measurable'}));await user.selectOptions(screen.getByLabelText('Value'),'currency');expect(screen.getByText(/Display example:.*1,234.56/)).toBeTruthy();await user.click(screen.getByRole('button',{name:'Save'}));await waitFor(()=>expect(api.saveMeasurable).toHaveBeenCalledWith(expect.objectContaining({id:'measure',valueType:'currency',rev:2})))
 })
})

describe('direct issue ranking',()=>{
 it('saves a ranking from the list without opening an editor',async()=>{
  render(<Issues/>);const select=await screen.findByRole('combobox',{name:'Ranking for Zulu issue'});await userEvent.setup().selectOptions(select,'2');await waitFor(()=>expect(api.saveIssue).toHaveBeenCalledWith({companyId:'source',id:'one',rev:4,title:'Zulu issue',priority:2}));expect(screen.queryByRole('dialog')).toBeNull();expect(screen.queryByRole('form',{name:'Edit issue inline'})).toBeNull()
 })
 it('restores the original number and displays a failed-save error',async()=>{
  api.saveIssue.mockRejectedValue(new Error('Example revision conflict'));render(<Issues/>);const select=await screen.findByRole('combobox',{name:'Ranking for Zulu issue'});await userEvent.setup().selectOptions(select,'1');await screen.findByRole('alert');expect((select as HTMLSelectElement).value).toBe('5');expect(screen.getByText('Example revision conflict')).toBeTruthy()
 })
 it('disables ranking changes on read-only issues',()=>{
  render(<IssuePriority issue={{...baseIssue,readOnly:true}} companyId="source" onSaved={()=>{}}/>);expect((screen.getByRole('combobox',{name:'Ranking for Zulu issue'}) as HTMLSelectElement).disabled).toBe(true)
 })
 it('prevents another ranking write while a save is pending',async()=>{
  let finish:(value:unknown)=>void=()=>{};api.saveIssue.mockReturnValue(new Promise(resolve=>{finish=resolve}));render(<IssuePriority issue={baseIssue} companyId="source" onSaved={()=>{}}/>);const select=screen.getByRole('combobox',{name:'Ranking for Zulu issue'});await userEvent.setup().selectOptions(select,'3');expect((select as HTMLSelectElement).disabled).toBe(true);expect(api.saveIssue).toHaveBeenCalledTimes(1);finish({});await waitFor(()=>expect((select as HTMLSelectElement).disabled).toBe(false))
 })
 it('allows an unranked issue to receive a 1–5 ranking',async()=>{
  render(<IssuePriority issue={{...baseIssue,priority:null}} companyId="source" onSaved={()=>{}}/>);const select=screen.getByRole('combobox',{name:'Ranking for Zulu issue'});expect((select as HTMLSelectElement).value).toBe('');await userEvent.setup().selectOptions(select,'4');await waitFor(()=>expect(api.saveIssue).toHaveBeenCalledWith(expect.objectContaining({priority:4})))
 })
})

describe('issue team checkboxes',()=>{
 beforeEach(()=>{state.current.issueTeamMapping=true})
 it('shows only accessible teams and allows removing the original mapping in the modal',async()=>{
  render(<Issues/>);await screen.findByRole('button',{name:'Edit issue Zulu issue'});const user=userEvent.setup();await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit issue'}));const group=within(screen.getByRole('group',{name:'Teams that can display this issue'}));expect(group.getAllByRole('checkbox')).toHaveLength(2);expect(group.queryByRole('combobox')).toBeNull();await user.click(group.getByRole('checkbox',{name:'Source team'}));await user.click(group.getByRole('checkbox',{name:'Second team'}));await user.click(screen.getByRole('button',{name:'Save'}));await waitFor(()=>expect(api.saveIssue).toHaveBeenCalledWith(expect.objectContaining({id:'one',rev:4,assignedTeamIds:['second']})))
 })
 it('offers the same mappings in the inline editor',async()=>{
  render(<Issues/>);const user=userEvent.setup();await screen.findByRole('button',{name:'Edit issue Zulu issue'});await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit inline'}));await user.click(screen.getByRole('checkbox',{name:'Second team'}));await user.click(screen.getByRole('button',{name:'Save issue'}));await waitFor(()=>expect(api.saveIssue).toHaveBeenCalledWith(expect.objectContaining({assignedTeamIds:['source','second']})))
 })
 it('defaults new issues to the selected team and accepts additional teams',async()=>{
  render(<Issues/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'+ Issue'}));expect((screen.getByRole('checkbox',{name:'Source team'}) as HTMLInputElement).checked).toBe(true);await user.type(screen.getByLabelText('Issue'),'Example mapped issue');await user.click(screen.getByRole('checkbox',{name:'Second team'}));await user.click(screen.getByRole('button',{name:'Save'}));await waitFor(()=>expect(api.saveIssue).toHaveBeenCalledWith(expect.objectContaining({title:'Example mapped issue',assignedTeamIds:['source','second']})))
 })
 it('retains checkbox selections when a mapping save fails',async()=>{
  api.saveIssue.mockRejectedValue(new Error('Mapping save failed'));render(<Issues/>);const user=userEvent.setup();await screen.findByRole('button',{name:'Edit issue Zulu issue'});await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit inline'}));await user.click(screen.getByRole('checkbox',{name:'Second team'}));await user.click(screen.getByRole('button',{name:'Save issue'}));await screen.findByText('Mapping save failed');expect((screen.getByRole('checkbox',{name:'Second team'}) as HTMLInputElement).checked).toBe(true)
 })
 it('does not expose team mappings on private meeting issues',async()=>{
  api.getIssues.mockResolvedValue({rows:[{...baseIssue,meetingId:'private'}]});render(<Issues/>);const user=userEvent.setup();await screen.findByRole('button',{name:'Edit issue Zulu issue'});await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit inline'}));expect(screen.queryByRole('group',{name:'Issue team mappings'})).toBeNull();await user.click(screen.getByRole('button',{name:'Save issue'}));await waitFor(()=>expect(api.saveIssue).toHaveBeenCalled());expect(api.saveIssue.mock.calls[0][0]).not.toHaveProperty('assignedTeamIds')
 })
})

describe('live meetings and action items',()=>{
 const live=()=>({id:'live',companyId:'source',meetingId:'',date:'2026-11-12',title:'Example live meeting',hostId:'b',hostName:'Owner B',status:'running' as const,activeIndex:0,activeStartedAt:Date.now(),startedAt:Date.now(),endedAt:null,sections:defaultLiveSections(),rev:1,participants:[{userId:'b',name:'Owner B',joinedAt:1,rating:null,updatedAt:1}],joined:false,canControl:false,serverNow:Date.now()})
 it('joins an existing session from the lobby',async()=>{
  state.current.liveMeetings=true;const session=live();api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()});api.liveSessionAction.mockResolvedValue({...session,joined:true,participants:[...session.participants,{userId:'a',name:'Owner A',joinedAt:2,rating:null,updatedAt:2}]});render(<LiveMeetings companyId="source"/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Join meeting'}));await waitFor(()=>expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'join',sessionId:'live'})));expect(screen.getByRole('complementary',{name:'Meeting agenda'})).toBeTruthy();expect(screen.getByRole('button',{name:'Next'})).toBeTruthy()
 })
 it('starts a shared meeting and gives the facilitator timer controls',async()=>{
  state.current.liveMeetings=true;api.getLiveSessions.mockResolvedValue({sessions:[],serverNow:Date.now()});api.liveSessionAction.mockResolvedValue({...live(),hostId:'a',hostName:'Owner A',joined:true,canControl:true});render(<LiveMeetings companyId="source"/>);const user=userEvent.setup();await user.selectOptions(screen.getByLabelText('Meeting type'),'l10');await user.click(screen.getByRole('button',{name:'Start a meeting'}));await screen.findByRole('button',{name:'Next'});expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'start',companyId:'source',meetingTypeId:'l10'}));await user.click(screen.getByRole('button',{name:'Pause'}));await waitFor(()=>expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'pause',sessionId:'live',rev:1})))
 })
 it('keeps the 1–10 rating for joined custom meeting participants',async()=>{
  state.current.liveMeetings=true;const session={...live(),meetingId:'private',meetingTypeId:'custom-private',status:'ended' as const,joined:true,participants:[...live().participants,{userId:'a',name:'Owner A',joinedAt:2,rating:null,updatedAt:2}]};api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()});api.liveSessionAction.mockResolvedValue(session);render(<MemoryRouter><LiveMeetings companyId="source" meetingId="private"/></MemoryRouter>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Past meetings'}));await user.click(await screen.findByRole('button',{name:'View recap'}));const ratings=within(screen.getByRole('group',{name:'Your meeting rating'}));expect(ratings.getAllByRole('button')).toHaveLength(10);await user.click(ratings.getByRole('button',{name:'9'}));await waitFor(()=>expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'rate',rating:9})))
 })
 it('requires four one-on-one answers and shows the composite out of eight', async () => {
  state.current.liveMeetings = true
  const host = {...live().participants[0],rating:6,ratingMax:8}
  const attendee = {userId:'a',name:'Owner A',joinedAt:2,rating:6,updatedAt:2}
  const session = {
   ...live(), meetingId:'private', meetingTypeId:'one-on-one', status:'ended' as const,
   joined:true, participants:[host,attendee],
   oneOnOneRatingSummary:{count:1,categoryAverages:{timeliness:1,personalFocus:2,teamHealth:1,feeling:2},composite:6},
  }
  const choices = {timeliness:2,personalFocus:1,teamHealth:2,feeling:2}
  api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()})
  api.liveSessionAction.mockResolvedValue({
   ...session, yourOneOnOneRating:choices,
   oneOnOneRatingSummary:{count:2,categoryAverages:{timeliness:1.5,personalFocus:1.5,teamHealth:1.5,feeling:2},composite:6.5},
   participants:[host,{...attendee,rating:7,ratingMax:8}],
  })
  render(<MemoryRouter><LiveMeetings companyId="source" meetingId="private" requestedSessionId="live"/></MemoryRouter>)
  const form = within(await screen.findByRole('region',{name:'Rate this one-on-one'}))
  expect(form.getAllByRole('group')).toHaveLength(4)
  expect(form.queryByRole('group',{name:'L10 format'})).toBeNull()
  expect(form.queryByRole('link',{name:'Watch the L10 video'})).toBeNull()
  expect(form.getByText('Saved rating 6/10')).toBeTruthy()

  const user = userEvent.setup()
  const answer = (category:string, percent:string) => user.click(within(form.getByRole('group',{name:category})).getByRole('radio',{name:percent}))
  const save = form.getByRole<HTMLButtonElement>('button',{name:'Save rating'})
  await answer('Timeliness','90%+')
  await answer('Personal focus','50–90%')
  await answer('Team health','90%+')
  expect(save.disabled).toBe(true)
  await answer('Feeling','90%+')
  expect(form.getByText('Your score 7/8')).toBeTruthy()
  await user.click(save)
  await form.findByText('Saved rating 7/8')
  expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'rate',meetingId:'private',ratingChoices:choices}))
  expect(screen.getByText('· 6/8')).toBeTruthy()
  expect(screen.getByText('· 7/8')).toBeTruthy()
  const summary = within(screen.getByRole('region',{name:'Composite one-on-one score'}))
  expect(summary.getByText('2 complete ratings')).toBeTruthy()
  expect(summary.getByText('Overall average (out of 8)')).toBeTruthy()
  expect(summary.getByText('Category scores are out of 2.')).toBeTruthy()
  expect(summary.getAllByRole('definition').map(value=>value.textContent)).toEqual(['6.5','1.5','1.5','1.5','2.0'])
 })
 it('requires all five Tactical answers and saves them without replacing existing participant ratings', async () => {
  state.current.liveMeetings = true
  const current = live()
  const attendee = {userId:'a',name:'Owner A',joinedAt:2,rating:null,updatedAt:2}
  const session = {
   ...current, meetingTypeId:'l10', status:'ended' as const, joined:true,
   participants:[{...current.participants[0], rating:9}, attendee],
  }
  const choices = {timeliness:2, personalFocus:1, l10Format:1, teamHealth:2, feeling:2}
  api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()})
  api.liveSessionAction.mockRejectedValueOnce(new Error('Could not save rating'))
  api.liveSessionAction.mockResolvedValueOnce({
   ...session, yourTacticalRating:choices,
   participants:[session.participants[0], {...attendee,rating:8}],
   tacticalRatingSummary:{count:1,categoryAverages:choices,composite:8},
  })
  render(<MemoryRouter><LiveMeetings companyId="source" requestedSessionId="live"/></MemoryRouter>)
  const user = userEvent.setup()
  await screen.findByRole('heading',{name:'Rate this Tactical meeting'})
  const ratingForm = within(screen.getByRole('region',{name:'Rate this Tactical meeting'}))
  for (const label of ['Timeliness','Personal focus','L10 format','Team health','Feeling']) {
   const group = within(ratingForm.getByRole('group',{name:label}))
   expect(group.getByText('Select the percent achievement in this category')).toBeTruthy()
  }
  expect(ratingForm.getByRole('link',{name:'Watch the L10 video'}).getAttribute('href')).toBe(
   'https://www.youtube.com/watch?v=1_iAxgB5k-k&pp=ygUWTDEwIG1lZXRpbmcgZ3VpZGVsaW5lcw%3D%3D',
  )
  const guidelines = ratingForm.getByText('L10 guidelines',{exact:true})
  expect(guidelines.parentElement?.hasAttribute('open')).toBe(false)
  await user.click(guidelines)
  expect(guidelines.parentElement?.hasAttribute('open')).toBe(true)
  expect(ratingForm.getByRole('heading',{name:'Roles & Attendance Rules'})).toBeTruthy()
  expect(ratingForm.getByText('Bottlenecks go in permanent headlines.')).toBeTruthy()
  await user.click(guidelines)
  expect(guidelines.parentElement?.hasAttribute('open')).toBe(false)
  expect(screen.getByText('· 9/10')).toBeTruthy()
  const save = screen.getByRole<HTMLButtonElement>('button',{name:'Save rating'})
  const answer = (category:string, percent:string) => user.click(within(screen.getByRole('group',{name:category})).getByRole('radio',{name:percent}))
  await answer('Timeliness','90%+')
  await answer('Personal focus','50–90%')
  await answer('L10 format','50–90%')
  await answer('Team health','90%+')
  expect(save.disabled).toBe(true)
  expect(api.liveSessionAction).not.toHaveBeenCalled()
  await answer('Feeling','90%+')
  expect(screen.getByText('Your score 8/10')).toBeTruthy()
  await user.click(save)
  await screen.findByText('Could not save rating')
  expect(save.disabled).toBe(false)
  expect(screen.getByText('Your score 8/10')).toBeTruthy()
  expect(screen.queryByRole('region',{name:'Composite team score'})).toBeNull()
  await user.click(save)
  await screen.findByText('Saved rating 8/10')
  expect(api.liveSessionAction).toHaveBeenLastCalledWith(expect.objectContaining({command:'rate',sessionId:'live',tacticalRatingChoices:choices}))
  expect(api.liveSessionAction.mock.lastCall?.[0]).not.toHaveProperty('rating')
  expect(screen.getByText('· 9/10')).toBeTruthy()
  expect(screen.getByText('· 8/10')).toBeTruthy()
  expect(save.disabled).toBe(true)
  const summary = within(screen.getByRole('region',{name:'Composite team score'}))
  expect(summary.getByText('1 complete rating')).toBeTruthy()
  expect(summary.getByText('Overall average (out of 10)')).toBeTruthy()
  expect(summary.getAllByRole('definition').map(value=>value.textContent)).toEqual(['8.0','2.0','1.0','1.0','2.0','2.0'])
 })
 it('does not show the form to a person who never joined the Tactical meeting', async () => {
  state.current.liveMeetings = true
  const session = {...live(),meetingTypeId:'l10',status:'ended' as const}
  api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()})
  render(<MemoryRouter><LiveMeetings companyId="source" requestedSessionId="live"/></MemoryRouter>)
  await screen.findByRole('heading',{name:'Participants'})
  expect(screen.queryByRole('heading',{name:'Rate this Tactical meeting'})).toBeNull()
 })
 it('places the agenda in the sidebar and shows only the active populated section',async()=>{
  const slot=document.createElement('div');slot.id='live-meeting-sidebar';document.body.append(slot)
  try {
   state.current.liveMeetings=true
   const session={...live(),hostId:'a',joined:true,canControl:true}
   api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()})
   api.liveSessionAction.mockResolvedValue({...session,activeIndex:1,rev:2})
   const headline={id:'headline',body:'Example team headline',createdByName:'Owner A',createdAt:'2026-11-12',type:'customer' as const,readDate:null};api.getHeadlines.mockResolvedValue({rows:[headline]});const review=await api.getL10();api.getL10.mockResolvedValue({...review,headlines:[headline],issues:[baseIssue]})
   render(<LiveMeetings companyId="source"/>);const user=userEvent.setup()
   await user.click(await screen.findByRole('button',{name:'Open meeting'}))
   const sidebar=within(slot);expect(sidebar.getAllByRole('button').map(button=>button.textContent?.split('0:00')[0])).toHaveLength(6)
   expect(sidebar.getByRole('complementary',{name:'Meeting agenda'})).toBeTruthy()
   const panel=within(await screen.findByRole('region',{name:'Current meeting section'}))
   expect(panel.getByRole('heading',{name:'Segue'})).toBeTruthy();expect(panel.getByText('Share one personal win, and one professional win.')).toBeTruthy();expect(screen.getAllByText('Example team headline').every(node=>node.closest('[hidden]'))).toBe(true);expect(screen.getAllByText('Zulu issue').every(node=>node.closest('[hidden]'))).toBe(true)
   await waitFor(()=>expect(api.getL10).toHaveBeenCalledWith('source'));expect(api.getScorecard).not.toHaveBeenCalled();expect(api.getRocks).not.toHaveBeenCalled();expect(api.getTodos).not.toHaveBeenCalled();expect(api.getIssues).not.toHaveBeenCalled()
   const loadedMeetingDataCalls=api.getL10.mock.calls.length, loadedHeadlines=api.getHeadlines.mock.calls.length, loadedRocks=api.getRocks.mock.calls.length, loadedTodos=api.getTodos.mock.calls.length, loadedScorecard=api.getScorecard.mock.calls.length, loadedIssues=api.getIssues.mock.calls.length
   await user.click(screen.getByRole('button',{name:'Next'}))
   expect(await panel.findByRole('heading',{name:'Headlines'})).toBeTruthy();expect(panel.getByText('Example team headline')).toBeTruthy();expect(panel.queryByRole('heading',{name:'Segue'})).toBeNull();expect(screen.getAllByText('Zulu issue').every(node=>node.closest('[hidden]'))).toBe(true);expect(api.getL10).toHaveBeenCalledTimes(loadedMeetingDataCalls);expect(api.getHeadlines).toHaveBeenCalledTimes(loadedHeadlines);expect(api.getRocks).toHaveBeenCalledTimes(loadedRocks);expect(api.getTodos).toHaveBeenCalledTimes(loadedTodos);expect(api.getScorecard).toHaveBeenCalledTimes(loadedScorecard);expect(api.getIssues).toHaveBeenCalledTimes(loadedIssues)
   expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'select',index:1}));expect(api.getL10).toHaveBeenCalledWith('source')
   expect(screen.queryByRole('button',{name:'All meetings'})).toBeNull()
  } finally {cleanup();slot.remove()}
 })
 it('uses stored indexes to advance older sessions in the requested order',async()=>{
  state.current.liveMeetings=true
  const legacy={...live(),joined:true,canControl:true,sections:['segue','scorecard','rocks','headlines','todos','ids','conclude'].map(id=>({id,label:id,minutes:5,spentMs:1234}))}
  api.getLiveSessions.mockResolvedValue({sessions:[legacy],serverNow:Date.now()});api.liveSessionAction.mockResolvedValue({...legacy,activeIndex:3})
  render(<LiveMeetings companyId="source"/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Open meeting'}));await user.click(screen.getByRole('button',{name:'Next'}));await waitFor(()=>expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'select',index:3})))
  expect(screen.queryByRole('button',{name:/Rock review/})).toBeNull()
 })
 it('shows the next meeting section before the server saves the selection',async()=>{
  state.current.liveMeetings=true
  const session={...live(),hostId:'a',joined:true,canControl:true}
  api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()})
  let finish!: (value:typeof session)=>void
  api.liveSessionAction.mockImplementation(()=>new Promise(resolve=>{finish=resolve}))
  render(<LiveMeetings companyId="source"/>);const user=userEvent.setup()
  await user.click(await screen.findByRole('button',{name:'Open meeting'}))
  const panel=within(await screen.findByRole('region',{name:'Current meeting section'}))
  expect(panel.getByRole('heading',{name:'Segue'})).toBeTruthy()
  await user.click(screen.getByRole('button',{name:'Next'}))
  expect(panel.getByRole('heading',{name:'Headlines',level:2})).toBeTruthy()
  expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'select',index:1}))
  finish({...session,activeIndex:1,rev:2,serverNow:Date.now()})
  await waitFor(()=>expect(panel.getByRole('heading',{name:'Headlines',level:2})).toBeTruthy())
 })
 it.each(['headlines','todos','scorecard','ids','conclude'])('renders only the selected %s review panel',async section=>{
  render(<L10 embedded section={section}/>);const panel=within(await screen.findByRole('region',{name:'Current meeting section'}));await waitFor(()=>expect(panel.getAllByRole('heading')).toHaveLength(section==='headlines'?3:1));expect(screen.queryByRole('heading',{name:'Team scorecard and review lists'})).toBeNull()
 })
 it('shows total and section time separately and calls a tangent without timer control',async()=>{
  state.current.liveMeetings=true
  const sectionTime=Date.now()-12000
  const session={...live(),joined:true,canControl:false,activeIndex:1,activeStartedAt:sectionTime,sections:defaultLiveSections().map((section,index)=>({...section,spentMs:index===0?60000:0})),tangents:[]}
  api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()})
  api.liveSessionAction.mockResolvedValue({...session,tangents:[{id:'new-tangent',userId:'a',name:'Owner A',calledAt:Date.now()}]})
  render(<LiveMeetings companyId="source"/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Open meeting'}))
  const seconds=(label:string)=>{const [m,s]=screen.getByLabelText(label).textContent!.split(':').map(Number);return m*60+s}
  expect(seconds('Total time spent')-seconds('Section time spent')).toBe(60)
  expect(screen.getByRole('button',{name:'Next'})).toBeTruthy()
  await user.click(screen.getByRole('button',{name:'Tangent'}));await screen.findByText('Tangent called.')
  expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'tangent',sessionId:'live'}))
  expect(screen.getByRole('alert').textContent).toContain('Owner A');expect(screen.getByTestId('tangent-fireworks')).toBeTruthy()
  await user.click(screen.getByRole('button',{name:'Dismiss tangent alert'}));expect(screen.queryByText('Tangent called.')).toBeNull();expect(screen.queryByTestId('tangent-fireworks')).toBeNull()
 })
 it('alerts a joined viewer when another participant calls a tangent through shared updates',async()=>{
  vi.useFakeTimers()
  try {
   state.current.liveMeetings=true
   const session={...live(),joined:true,tangents:[]}
   api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()})
   render(<LiveMeetings companyId="source"/>);await act(async()=>{await Promise.resolve()})
   fireEvent.click(screen.getByRole('button',{name:'Open meeting'}))
   api.getLiveSessions.mockResolvedValue({sessions:[{...session,tangents:[{id:'remote',userId:'b',name:'Owner B',calledAt:Date.now()}]}],serverNow:Date.now()})
   await act(async()=>{await vi.advanceTimersByTimeAsync(3000)})
   expect(screen.getByTestId('tangent-fireworks')).toBeTruthy();expect(screen.getByRole('alert').textContent).toContain('Tangent called.');expect(screen.getByRole('alert').textContent).toContain('Owner B');expect(api.liveSessionAction).not.toHaveBeenCalled()
   await act(async()=>{await vi.advanceTimersByTimeAsync(3500)});expect(screen.queryByTestId('tangent-fireworks')).toBeNull();expect(screen.getByRole('alert')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Dismiss tangent alert'}));await act(async()=>{await vi.advanceTimersByTimeAsync(3000)});expect(screen.queryByText('Tangent called.')).toBeNull()
  } finally {cleanup();vi.useRealTimers()}
 })
 it('does not replay old tangent alerts when opening a session',async()=>{
  state.current.liveMeetings=true
  api.getLiveSessions.mockResolvedValue({sessions:[{...live(),joined:true,tangents:[{id:'old',userId:'b',name:'Owner B',calledAt:1}]}],serverNow:Date.now()})
  render(<LiveMeetings companyId="source"/>);await userEvent.setup().click(await screen.findByRole('button',{name:'Open meeting'}));expect(screen.queryByText('Tangent called.')).toBeNull()
 })
 it('uses normal Issues controls and collapsed details inside the active meeting',async()=>{
  state.current.liveMeetings=true;const review=await api.getL10();api.getL10.mockResolvedValue({...review,issues:[baseIssue,{...baseIssue,id:'two',title:'Alpha issue',ownerId:'a',createdDate:'2026-11-10'}]});api.getLiveSessions.mockResolvedValue({sessions:[{...live(),activeIndex:4,joined:true}],serverNow:Date.now()})
  render(<LiveMeetings companyId="source"/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Open meeting'}))
  await screen.findByRole('button',{name:'Edit issue Zulu issue'})
  expect(screen.getAllByRole('heading',{name:/^Issues$/})).toEqual([screen.getByRole('heading',{name:'Issues',level:2})])
  expect(screen.getByLabelText('Total time spent')).toBeTruthy()
  expect(screen.getByLabelText('Section time spent')).toBeTruthy()
  const sort=within(within(screen.getByRole('region',{name:'New issues'})).getByRole('group',{name:'Sort issues'}));expect(sort.getAllByRole('button').map(button=>button.textContent)).toEqual(['Importance ↓','Date','Name'])
  expect(screen.getAllByText('Example issue description').some(node=>node.closest('[hidden]'))).toBe(true)
  await user.click(screen.getAllByRole('button',{name:'Show details'})[0]);expect(screen.getAllByText('Example issue description').some(node=>!node.closest('[hidden]'))).toBe(true)
  await user.click(sort.getByRole('button',{name:'Name'}));expect(screen.getAllByRole('button',{name:/^Edit issue /})[0].textContent).toBe('Alpha issue')
  await user.click(sort.getByRole('button',{name:'Name'}));expect(screen.getAllByRole('button',{name:/^Edit issue /})[0].textContent).toBe('Zulu issue')
 })
 it('restarts the shared Issues timer from the New issues bar and refreshes it when a Permanent Issue is solved',async()=>{
  state.current.liveMeetings=true
  const permanent={...baseIssue,permanent:true}
  const review=await api.getL10()
  const data={...review,issues:[permanent]}
  api.getL10.mockResolvedValue(data)
  api.getIssues.mockResolvedValue({rows:[permanent]})
  let session={...live(),activeIndex:4,activeStartedAt:Date.now()-181000,joined:true,issueTimerEnabled:true}
  api.getLiveSessions.mockImplementation(async()=>({sessions:[session],serverNow:Date.now()}))
  api.liveSessionAction.mockImplementation(async()=>{
   session={...session,rev:2,sections:session.sections.map((section,index)=>index===4
    ? {...section,issueTimerOffsetMs:Date.now()-session.activeStartedAt} : section)}
   return session
  })
  api.solveIssue.mockImplementationOnce(async()=>{
   session={...session,rev:3,sections:session.sections.map((section,index)=>index===4
    ? {...section,issueTimerOffsetMs:Date.now()-session.activeStartedAt} : section)}
   return {...permanent,status:'solved'}
  })
  const user=userEvent.setup()
  render(<LiveMeetings companyId="source"/>)
  await user.click(await screen.findByRole('button',{name:'Open meeting'}))
  const issues=within(await screen.findByRole('region',{name:'New issues'}))
  const timer=issues.getByRole('timer',{name:'Issue discussion timer'})
  expect(timer.className).toContain('--yellow')
  await user.click(issues.getByRole('button',{name:'Restart timer'}))
  expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'resetIssueTimer',sessionId:'live',rev:1}))
  await waitFor(()=>expect(timer.textContent).toBe('0:00'))
  const permanentIssues=within(screen.getByRole('region',{name:'Permanent issues'}))
  await user.click(permanentIssues.getByRole('button',{name:'Solved'}))
  const dialog=within(screen.getByRole('dialog',{name:'Solve this issue'}))
  await user.click(dialog.getByRole('button',{name:'Solve, then add a To-Do'}))
  expect(api.solveIssue).toHaveBeenCalledWith(permanent.id,'',permanent.rev)
  await waitFor(()=>expect(api.getLiveSessions).toHaveBeenCalledTimes(2))
 })
 it('keeps the team review lists permanently expanded',async()=>{
  api.getL10.mockResolvedValue({agenda:defaultLiveSections().map(section=>({key:section.id,label:section.label,minutes:section.minutes})),scorecard:{rows:[],periods:[]},rocks:[],headlines:[],todos:{rows:[],completed:0,total:0,pct:null,target:.9},issues:[]});render(<L10 embedded/>);const heading=await screen.findByRole('heading',{name:'Team scorecard and review lists'});expect(heading.closest('details')).toBeNull();expect(screen.queryByText(/matching BlueStep endpoint/)).toBeNull()
 })
 it('uses Action Items with reversible Date and Name sorting',async()=>{
  api.getTodos.mockResolvedValue({rows:[{id:'one',title:'Example old action',ownerId:'b',ownerName:'Owner B',dueDate:'2026-11-10',status:'open'},{id:'two',title:'Example new action',ownerId:'a',ownerName:'Owner A',dueDate:'2026-11-12',status:'open'}]});render(<Todos/>);await screen.findByRole('button',{name:'Example old action'});expect(screen.getByRole('heading',{name:'Action Items'})).toBeTruthy();const user=userEvent.setup(),sort=within(screen.getByRole('group',{name:'Sort action items'}));await user.click(sort.getByRole('button',{name:'Date'}));expect(screen.getAllByRole('button',{name:/^Example .* action$/})[0].textContent).toBe('Example new action');await user.click(sort.getByRole('button',{name:'Name'}));expect(screen.getAllByRole('button',{name:/^Example .* action$/})[0].textContent).toBe('Example new action');await user.click(sort.getByRole('button',{name:'Name'}));expect(screen.getAllByRole('button',{name:/^Example .* action$/})[0].textContent).toBe('Example old action')
 })
})

describe('meeting lobby and type settings',()=>{
 it('defaults a two-member team to One-on-one and opens the private meeting form',async()=>{
  state.current.liveMeetings=true
  api.getLiveSessions.mockResolvedValue({serverNow:Date.now(),sessions:[]})
  render(<MemoryRouter><Meetings/></MemoryRouter>)
  expect((screen.getByLabelText('Meeting type') as HTMLSelectElement).value).toBe('one-on-one')
  const user=userEvent.setup()
  await user.click(screen.getByRole('button',{name:'Start private meeting'}))
  const form=within(await screen.findByRole('dialog',{name:'Start private meeting'}))
  await waitFor(()=>expect((form.getByLabelText('Scheduled meeting type') as HTMLSelectElement).value).toBe('one-on-one'))
  expect(form.getAllByRole<HTMLInputElement>('checkbox').map(input=>input.checked)).toEqual([true,true])
  expect(api.liveSessionAction).not.toHaveBeenCalled()
 })
 it('uses the selected roster and recalculates the default after switching teams',async()=>{
  const otherTeam=state.current.companies[1]
  const otherRoster=[...people,{id:'c',name:'Member C'}]
  state.current.liveMeetings=true
  state.current.multiCompany=true
  state.current.teams={source:people,second:otherRoster}
  state.current.setCompanyId=(id:string)=>{state.current.company=id==='source'?company:otherTeam}
  api.getLiveSessions.mockResolvedValue({serverNow:Date.now(),sessions:[]})
  const page=<MemoryRouter><Meetings/></MemoryRouter>
  const view=render(page)
  const user=userEvent.setup()
  const meetingType=()=>screen.getByLabelText('Meeting type') as HTMLSelectElement
  await user.selectOptions(meetingType(),'l10')
  expect(meetingType().value).toBe('l10')
  await user.selectOptions(screen.getByLabelText('Team'),'second')
  view.rerender(<MemoryRouter><Meetings/></MemoryRouter>)
  expect(meetingType().value).toBe('l10')
  await user.selectOptions(screen.getByLabelText('Team'),'source')
  view.rerender(<MemoryRouter><Meetings/></MemoryRouter>)
  expect(meetingType().value).toBe('one-on-one')
  expect(api.liveSessionAction).not.toHaveBeenCalled()
 })
 it('disables starting another live meeting for a busy team',async()=>{
  state.current.liveMeetings=true;api.getLiveSessions.mockResolvedValue({serverNow:Date.now(),teamBusy:true,sessions:[]});render(<LiveMeetings companyId="source" onPrivateMeetingTypeSelected={()=>{}}/>);await screen.findByText(/already has a live meeting in progress/);expect((screen.getByRole('button',{name:'Start private meeting'}) as HTMLButtonElement).disabled).toBe(true);expect(api.liveSessionAction).not.toHaveBeenCalled()
 })
 it('loads the schedule only when opened and can retry a failed request',async()=>{
  state.current.liveMeetings=true
  api.getLiveSessions.mockResolvedValue({serverNow:Date.now(),sessions:[]})
  api.getMeetings.mockRejectedValueOnce(new Error('Schedule unavailable'))
  const user=userEvent.setup()
  render(<MemoryRouter><Meetings/></MemoryRouter>)
  await screen.findByRole('button',{name:'Start private meeting'})
  expect(screen.queryByText('Scheduled private meetings')).toBeNull()
  expect(screen.queryByText('Team scorecard and review lists')).toBeNull()
  expect(api.getL10).not.toHaveBeenCalled()
  expect(api.getMeetings).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button',{name:'Scheduled meetings'}))
  const dialog=within(screen.getByRole('dialog',{name:'Scheduled private meetings'}))
  expect(api.getMeetings).toHaveBeenCalledWith('source',false)
  await user.click(await dialog.findByRole('button',{name:'Retry'}))
  expect(await dialog.findByText('No meetings yet')).toBeTruthy()
  expect(api.getMeetings).toHaveBeenCalledTimes(2)
 })
 it('keeps both Dashboard editors available after deferred loading',async()=>{
  api.getMy90.mockResolvedValue({
   todos:[{id:'t',companyId:'source',status:'open',title:'Call vendor',ownerId:'a',ownerName:'Owner A',dueDate:'2026-12-03'}],
   rocks:[{...rock,companyId:'source'}],milestones:[],measurables:[]
  })
  const user=userEvent.setup()
  render(<MemoryRouter><My90/></MemoryRouter>)
  await user.click(await screen.findByText('Call vendor'))
  const editor=await screen.findByRole('dialog',{name:'Edit action item'})
  await user.click(within(editor).getByRole('button',{name:'Close'}))
  await user.click(screen.getByText(rock.title))
  expect(await screen.findByRole('dialog',{name:'Edit rock'})).toBeTruthy()
  expect(api.getMy90).toHaveBeenCalledTimes(1)
 })
 it('renders a saved custom agenda order and sends the stored section index',async()=>{
  state.current.liveMeetings=true
  const sections=[{id:'discuss',kind:'notes',label:'Strategy discussion',minutes:20,spentMs:0,prompt:'Review priorities.'},{id:'finish',kind:'conclude',label:'Wrap up',minutes:5,spentMs:0,prompt:''}]
  const session={id:'custom',companyId:'source',meetingTypeId:'custom',title:'Custom meeting',hostId:'a',hostName:'Owner A',status:'running',activeIndex:0,activeStartedAt:Date.now(),startedAt:Date.now(),endedAt:null,sections,rev:1,participants:[],joined:true,canControl:true,serverNow:Date.now()}
  api.getLiveSessions.mockResolvedValue({serverNow:Date.now(),sessions:[session]});api.liveSessionAction.mockResolvedValue({...session,activeIndex:1});render(<LiveMeetings companyId="source"/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Open meeting'}));expect(screen.getByRole('heading',{name:'Strategy discussion',level:2})).toBeTruthy();expect(screen.getByText('Review priorities.')).toBeTruthy();expect(within(screen.getByRole('complementary',{name:'Meeting agenda'})).getAllByRole('button')).toHaveLength(2);await user.click(screen.getByRole('button',{name:'Next'}));await waitFor(()=>expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'select',index:1})))
 })
 it('edits and saves a type with a revision while leaving defaults scoped correctly',async()=>{
  render(<MeetingTypesAdmin/>);const user=userEvent.setup();await user.clear(await screen.findByLabelText('Section 1 name'));await user.type(screen.getByLabelText('Section 1 name'),'Opening check-in');await waitFor(()=>expect(api.saveOrganizationMeetingTemplates).toHaveBeenCalledWith(expect.objectContaining({rev:0,types:expect.arrayContaining([expect.objectContaining({id:'l10',scope:'team',sections:expect.arrayContaining([expect.objectContaining({label:'Opening check-in'})])})])})));expect(screen.getByRole('heading',{name:'Assign templates'})).toBeTruthy();await user.selectOptions(screen.getByLabelText('Meeting type to edit'),'one-on-one');expect((screen.getByLabelText('Meeting type to edit') as HTMLSelectElement).value).toBe('one-on-one')
 })
 it('keeps unsaved agenda changes after a failed save',async()=>{
  api.saveOrganizationMeetingTemplates.mockRejectedValue(new Error('Agenda changed. Reload first.'));render(<MeetingTypesAdmin/>);const user=userEvent.setup();await user.clear(await screen.findByLabelText('Section 1 name'));await user.type(screen.getByLabelText('Section 1 name'),'Opening');await screen.findByText('Agenda changed. Reload first.');expect((screen.getByLabelText('Section 1 name') as HTMLInputElement).value).toBe('Opening')
 })
})

describe('Rocks agenda content',()=>{
 it('saves Rocks as a selectable agenda content kind',async()=>{
  render(<MeetingTypesAdmin/>);const user=userEvent.setup();await user.selectOptions(await screen.findByLabelText('Section 1 content'),'rocks');await waitFor(()=>expect(api.saveOrganizationMeetingTemplates).toHaveBeenCalledWith(expect.objectContaining({types:expect.arrayContaining([expect.objectContaining({sections:expect.arrayContaining([expect.objectContaining({kind:'rocks'})])})])})))
 })
 it.each([undefined,'private-series'])('shows populated Rocks for the explicit meeting team (private=%s)',async meetingId=>{
  state.current.liveMeetings=true
  const review=await api.getL10();api.getL10.mockClear();api.getL10.mockResolvedValue({...review,rocks:[rock]})
  const sections=[{id:'rock-review',kind:'rocks',label:'Quarterly Rocks',minutes:5,spentMs:0},{id:'finish',kind:'conclude',label:'Conclusion',minutes:5,spentMs:0}]
  const session={id:'rocks-session',companyId:'meeting-team',meetingId:meetingId || '',date:'2026-11-12',meetingTypeId:'custom',title:'Example meeting',hostId:'a',hostName:'Owner A',status:'running',activeIndex:0,activeStartedAt:Date.now(),startedAt:Date.now(),endedAt:null,sections,rev:1,participants:[],joined:true,canControl:true,serverNow:Date.now()}
  api.getLiveSessions.mockResolvedValue({serverNow:Date.now(),sessions:[session]})
  render(<LiveMeetings companyId="meeting-team" meetingId={meetingId} date={meetingId?'2026-11-12':undefined}
   renderPrivateSection={({kind,label})=>kind==='rocks'?<Rocks embedded companyId="meeting-team" headingLabel={label}/>:null}/>)
  await userEvent.setup().click(await screen.findByRole('button',{name:'Open meeting'}))
  await screen.findByText('Example Rock')
  expect(screen.getByRole('heading',{name:'Quarterly Rocks',level:2})).toBeTruthy()
  expect(api.getRocks).toHaveBeenCalledWith('meeting-team','*',false,'own')
  if(meetingId)expect(api.getL10).not.toHaveBeenCalled()
  else expect(api.getL10).toHaveBeenCalledWith('meeting-team')
  expect(api.getHeadlines).not.toHaveBeenCalled()
  expect(api.getTodos).not.toHaveBeenCalled()
  expect(api.getScorecard).not.toHaveBeenCalled()
  expect(api.getIssues).not.toHaveBeenCalled()
 })
})

describe('agenda autosave structure',()=>{
 it('automatically saves content changes and keeps a final Conclusion when replacing it with Rocks',async()=>{
  render(<MeetingTypesAdmin/>);const user=userEvent.setup();await user.selectOptions(await screen.findByLabelText('Section 6 content'),'rocks');expect(screen.queryByRole('button',{name:'Save meeting types'})).toBeNull();await waitFor(()=>expect(api.saveOrganizationMeetingTemplates).toHaveBeenCalled());const sections=api.saveOrganizationMeetingTemplates.mock.calls[api.saveOrganizationMeetingTemplates.mock.calls.length-1][0].types[0].sections;expect(sections[5].kind).toBe('rocks');expect(sections).toHaveLength(7);expect(sections[6].kind).toBe('conclude');expect(sections.filter((section:any)=>section.kind==='conclude')).toHaveLength(1)
 })
 it('automatically saves section order while preventing Conclusion from leaving the end',async()=>{
  render(<MeetingTypesAdmin/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Move section 1 down'}));await waitFor(()=>expect(api.saveOrganizationMeetingTemplates).toHaveBeenCalled());expect(api.saveOrganizationMeetingTemplates.mock.calls[api.saveOrganizationMeetingTemplates.mock.calls.length-1][0].types[0].sections[0].kind).toBe('headlines');const lastSection=document.querySelector('.agenda-editor__sections li:last-child')!;expect(lastSection.querySelector('select')?.value).toBe('conclude');expect((lastSection.querySelector('.live-meeting__controls button:nth-child(2)') as HTMLButtonElement).disabled).toBe(true)
 })
})

describe('track record and typed meeting scheduling',()=>{
 it('keeps all-time rates visible when changing list filters',async()=>{
  api.getTodos.mockResolvedValue({rows:[],trackRecord:{asOf:'2026-11-12',rows:[{id:'a',name:'Owner A',onTime:3,scored:4,unscored:1,rate:.75},{id:'b',name:'Owner B',onTime:0,scored:0,unscored:2,rate:null}]}});render(<Todos/>);await screen.findByText('75%');const strip=screen.getByLabelText('Action item on-time rates');expect(strip.textContent).toContain('—');await userEvent.setup().click(screen.getByRole('button',{name:'Mine'}));await waitFor(()=>expect(api.getTodos).toHaveBeenCalledWith('source',true,'open','3m'));expect(within(strip).getByText('75%')).toBeTruthy()
 })
 it('populates the team roster and derives the title from the selected type',async()=>{
  state.current.teams={source:people,second:[{id:'c',name:'Member C'}]};render(<MeetingForm onDone={()=>{}}/>);await waitFor(()=>expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Tactical'));expect((screen.getByLabelText('Title') as HTMLInputElement).readOnly).toBe(true);expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Tactical');expect(screen.getAllByRole('checkbox').every(input=>(input as HTMLInputElement).checked)).toBe(true)
  const user=userEvent.setup();await user.selectOptions(screen.getByLabelText('Scheduled meeting type'),'one-on-one');expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('One-on-one');await user.type(screen.getByLabelText('Start time'),'09:30');await user.click(screen.getByRole('button',{name:'Create meeting'}));await waitFor(()=>expect(api.saveMeeting).toHaveBeenCalledWith(expect.objectContaining({companyId:'source',meetingTypeId:'one-on-one',title:'One-on-one',attendeeIds:['a','b'],recurrence:expect.objectContaining({startTime:'09:30'})})))
 })
 it('offers the existing meeting when the server rejects a duplicate schedule',async()=>{
  api.saveMeeting.mockRejectedValueOnce(new ApiError('A matching meeting already exists.',{
   code:'DUPLICATE_MEETING',current:{id:'existing',duplicateDate:'2026-12-15'},
  }))
  const onDone=vi.fn()
  render(<MemoryRouter><MeetingForm onDone={onDone}/></MemoryRouter>)
  const button=await screen.findByRole('button',{name:'Create meeting'})
  await waitFor(()=>expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Tactical'))
  fireEvent.change(screen.getByLabelText('Start time'),{target:{value:'09:00'}})
  fireEvent.click(button)
  const link=await screen.findByRole('link',{name:'Open existing meeting'})
  expect(link.getAttribute('href')).toBe('/meetings/existing?date=2026-12-15')
  expect(api.saveMeeting).toHaveBeenCalledTimes(1)
  expect(onDone).not.toHaveBeenCalled()
 })
 it('submits one private start and opens the occurrence returned by the server',async()=>{
  api.saveMeeting.mockResolvedValueOnce({id:'existing',companyId:'source'})
  api.liveSessionAction.mockResolvedValueOnce({id:'session-existing'})
  const onDone=vi.fn()
  render(<MemoryRouter><MeetingForm onDone={onDone} initialMeetingTypeId="one-on-one" startImmediately/></MemoryRouter>)
  const button=await screen.findByRole('button',{name:'Start private meeting'})
  await waitFor(()=>expect((button as HTMLButtonElement).disabled).toBe(false))
  await act(async()=>{fireEvent.click(button);fireEvent.click(button)})
  expect(api.saveMeeting).toHaveBeenCalledTimes(1)
  expect(api.saveMeeting).toHaveBeenCalledWith(expect.objectContaining({startNow:true}))
  expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({meetingId:'existing',command:'start'}))
  expect(onDone).toHaveBeenCalledWith(expect.objectContaining({id:'existing'}),'session-existing',expect.any(String))
 })
 it('can save a one-on-one for preview from the start dialog without starting a session',async()=>{
  const onDone=vi.fn()
  render(<MemoryRouter><MeetingForm onDone={onDone} initialMeetingTypeId="one-on-one" startImmediately/></MemoryRouter>)
  const button=await screen.findByRole('button',{name:'Save and preview'})
  await waitFor(()=>expect((button as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(button)
  await waitFor(()=>expect(onDone).toHaveBeenCalledWith(expect.objectContaining({id:'created'}),undefined,expect.any(String)))
  expect(api.saveMeeting).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({meetingTypeId:'one-on-one'}))
  expect(api.saveMeeting.mock.calls[0][0]).not.toHaveProperty('startNow')
  expect(api.liveSessionAction).not.toHaveBeenCalled()
 })
 it('clears the previous team attendees when a different team is selected',async()=>{
  state.current.teams={source:people,second:[{id:'c',name:'Member C'}]};api.getMeetingTypes.mockImplementation(async(teamId)=>({rev:0,types:defaultMeetingTypes().map(type=>({...type,name:type.id==='l10'&&teamId==='second'?'Second team review':type.name}))}));render(<MeetingForm onDone={()=>{}}/>);await waitFor(()=>expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Tactical'));const user=userEvent.setup();await user.selectOptions(screen.getByLabelText('Meeting team'),'second');await waitFor(()=>expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Second team review'));expect(screen.queryByText('Owner A')).toBeNull();expect(screen.getAllByRole('checkbox')).toHaveLength(1);expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);await user.type(screen.getByLabelText('Start time'),'09:30');await user.click(screen.getByRole('button',{name:'Create meeting'}));await waitFor(()=>expect(api.saveMeeting).toHaveBeenCalledWith(expect.objectContaining({companyId:'second',title:'Second team review',attendeeIds:['c'],recurrence:expect.objectContaining({startTime:'09:30'})})))
 })
 it('groups dashboard counts and shows milestone progress with clear labels',async()=>{
  api.getMy90.mockResolvedValue({todos:[{id:'old',status:'open',dueDate:'1900-01-01',title:'Old',ownerId:'a',ownerName:'Owner A'},{id:'future',status:'open',dueDate:'2099-01-01',title:'Future',ownerId:'a',ownerName:'Owner A'}],rocks:[{...rock,milestones:[{id:'late',done:false,dueDate:'1900-01-01'},{id:'done',done:true,dueDate:'1900-01-01'}]}],milestones:[],measurables:[measurable]});render(<MemoryRouter><My90/></MemoryRouter>);const actions=await screen.findByRole('region',{name:'Action item summary'});expect(actions.textContent).toContain('2 open');expect(actions.textContent).toContain('1 of these are overdue');const rocks=screen.getByRole('region',{name:'Rock summary'});expect(rocks.textContent).toContain('1 of 2 milestones complete');expect(rocks.textContent).toContain('1 overdue');expect(screen.getAllByRole('heading',{name:'My Scorecard Numbers'})).toHaveLength(2);expect(screen.queryByText('Latest red')).toBeNull()
 })
 it('uses initials before each measurable title without a visible full name',async()=>{
  const view=render(<Scorecard/>);const title=await screen.findByRole('button',{name:'Example measurable'});const row=title.closest('th')!;expect(row.querySelector('.meas__title')?.firstElementChild?.classList.contains('avatar')).toBe(true);expect(view.container.querySelector('.owner__name')).toBeNull();expect(row.querySelector('[aria-label="Owner A"]')).toBeTruthy()
 })
})

describe('permanent and cascaded headlines',()=>{
 const headline={id:'head',body:'Weekly review (PERMANENT AGENDA ITEM)',type:'customer',createdByName:'Owner A',createdAt:'2026-11-12',readDate:null,rev:1,sourceUrl:'https://example.com/report',sourceLabel:'Review report'}
 it('separates permanent review rows and replaces the action menu',async()=>{api.getHeadlines.mockResolvedValue({rows:[headline,{...headline,id:'news',body:'New team news'}]});render(<Headlines/>);const section=await screen.findByLabelText('Permanent headlines');await within(section).findByText('Weekly review');expect(within(section).getByRole('link',{name:'Review report'}).getAttribute('href')).toBe(headline.sourceUrl);expect(screen.queryByRole('button',{name:'Row actions'})).toBeNull();expect(screen.queryByRole('button',{name:'Mark read'})).toBeNull();expect(screen.getAllByRole('button',{name:'Cascade'})).toHaveLength(2)})
 it('publishes a headline to all selected teams from the meeting', async () => {
  state.current.me.isAdmin = true
  api.getHeadlineCascadeTeams.mockResolvedValue({rows:[{id:'source',name:'Source team'},{id:'second',name:'Second team'},{id:'third',name:'Third team'},{id:'fourth',name:'Fourth team'}]})
  api.cascadeHeadline.mockResolvedValue({id:'copy'})
  render(<Headlines embedded initialRows={[{...headline,type:'customer',archivedAt:null}]}/>)
  const user=userEvent.setup()
  await user.click(await screen.findByRole('button',{name:'Cascade'}))
  const dialog=within(screen.getByRole('dialog',{name:'Cascade headline'}))
  const publish=dialog.getByRole('button',{name:'Publish headline'}) as HTMLButtonElement
  expect(publish.disabled).toBe(true)
  await user.click(await dialog.findByRole('checkbox',{name:'Second team'}))
  await user.click(dialog.getByRole('checkbox',{name:'Third team'}))
  expect(dialog.queryByRole('checkbox',{name:'All teams'})).toBeNull()
  expect(dialog.queryByRole('checkbox',{name:'Source team'})).toBeNull()
  await user.click(publish)
  await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Cascade headline'})).toBeNull())
  expect(api.cascadeHeadline.mock.calls).toEqual([['head','second'],['head','third']])
 })
 it('lets a super user with organization access select and publish to every destination team', async () => {
  state.current.me.isSuper = true
  state.current.me.isAdmin = true
  api.getHeadlineCascadeTeams.mockResolvedValue({rows:[
   {id:'source',name:'Viewed team'},{id:'origin',name:'Originating team'},{id:'second',name:'Second team'},{id:'remote',name:'Another team'},
  ]})
  api.getHeadlines.mockResolvedValue({rows:[{...headline,sourceCompanyId:'origin'}]})
  api.cascadeHeadline.mockResolvedValue({id:'copy'})
  render(<Headlines/>)
  const user=userEvent.setup()
  await user.click(await screen.findByRole('button',{name:'Cascade'}))
  const dialog=within(screen.getByRole('dialog',{name:'Cascade headline'}))
  const all=await dialog.findByRole('checkbox',{name:'All teams'}) as HTMLInputElement
  const second=dialog.getByRole('checkbox',{name:'Second team'}) as HTMLInputElement
  await user.click(second)
  expect(all.indeterminate).toBe(true)
  await user.click(all)
  expect(all.checked).toBe(true)
  expect(dialog.queryByRole('checkbox',{name:'Originating team'})).toBeNull()
  expect((dialog.getByRole('checkbox',{name:'Another team'}) as HTMLInputElement).checked).toBe(true)
  await user.click(all)
  const publish=dialog.getByRole('button',{name:'Publish headline'}) as HTMLButtonElement
  expect(publish.disabled).toBe(true)
  await user.click(all)
  await user.click(publish)
  await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Cascade headline'})).toBeNull())
  expect(api.cascadeHeadline.mock.calls).toEqual([['head','source'],['head','second'],['head','remote']])
 })
 it('keeps All teams hidden for a super user with team-only Cascade access', async () => {
  state.current.me.isSuper = true
  api.getHeadlines.mockResolvedValue({rows:[headline]})
  render(<Headlines/>)
  const user=userEvent.setup()
  await user.click(await screen.findByRole('button',{name:'Cascade'}))
  const dialog=within(screen.getByRole('dialog',{name:'Cascade headline'}))
  await dialog.findByRole('checkbox',{name:'Second team'})
  expect(dialog.queryByRole('checkbox',{name:'All teams'})).toBeNull()
 })
 it('keeps only failed teams selected and retries them without republishing successful copies', async () => {
  api.getHeadlines.mockResolvedValue({rows:[headline]})
  api.getHeadlineCascadeTeams.mockResolvedValue({rows:[{id:'second',name:'Second team'},{id:'third',name:'Third team'}]})
  api.cascadeHeadline.mockResolvedValue({id:'copy'}).mockResolvedValueOnce({id:'second-copy'}).mockRejectedValueOnce(new Error('Service unavailable.'))
  render(<Headlines/>)
  const user=userEvent.setup()
  await user.click(await screen.findByRole('button',{name:'Cascade'}))
  const dialog=within(screen.getByRole('dialog',{name:'Cascade headline'}))
  await user.click(await dialog.findByRole('checkbox',{name:'Second team'}))
  await user.click(dialog.getByRole('checkbox',{name:'Third team'}))
  await user.click(dialog.getByRole('button',{name:'Publish headline'}))
  expect((await dialog.findByRole('alert')).textContent).toContain('Third team. Service unavailable.')
  expect((dialog.getByRole('checkbox',{name:'Second team, published'}) as HTMLInputElement).disabled).toBe(true)
  expect((dialog.getByRole('checkbox',{name:'Third team'}) as HTMLInputElement).checked).toBe(true)
  await user.click(dialog.getByRole('button',{name:'Publish headline'}))
  await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Cascade headline'})).toBeNull())
  expect(api.cascadeHeadline.mock.calls).toEqual([['head','second'],['head','third'],['head','third']])
 })
 it('saves permanent items with a labeled source link',async()=>{api.getHeadlines.mockResolvedValue({rows:[]});api.saveHeadline.mockResolvedValue({id:'new'});render(<Headlines/>);const user=userEvent.setup();await user.click(screen.getByRole('button',{name:'+ Permanent headline'}));await user.type(screen.getByLabelText('Headline'),'Weekly review');await user.type(screen.getByLabelText('Source URL'),'https://example.com');await user.click(screen.getByRole('button',{name:'Add headline'}));await waitFor(()=>expect(api.saveHeadline).toHaveBeenCalledWith(expect.objectContaining({permanent:true,sourceUrl:'https://example.com',body:'Weekly review'})))})
})

it('shows org-wide templates and saves template edits without a team selector',async()=>{
 render(<MeetingTypesAdmin/>);const field=await screen.findByLabelText('Section 1 name');fireEvent.change(field,{target:{value:'Shared check-in'}});fireEvent.blur(field);await waitFor(()=>expect(api.saveOrganizationMeetingTemplates).toHaveBeenCalledWith(expect.objectContaining({rev:0,templateRev:0,types:expect.arrayContaining([expect.objectContaining({id:'l10',sections:expect.arrayContaining([expect.objectContaining({label:'Shared check-in'})])})])})));expect(screen.queryByLabelText('Team')).toBeNull();await screen.findByText('All changes saved')
})

describe('meeting template tool and shared review layouts',()=>{
 it('creates and copies reusable templates, with assignments in a separate section',async()=>{render(<MeetingTypesAdmin/>);await screen.findByLabelText('Section 1 name');const user=userEvent.setup();expect(screen.getByRole('heading',{name:'Assign templates'})).toBeTruthy();await user.click(screen.getByRole('button',{name:'Copy selected'}));await waitFor(()=>expect((screen.getByLabelText('Template name') as HTMLInputElement).value).toBe('Tactical copy'));await waitFor(()=>expect(api.saveOrganizationMeetingTemplates).toHaveBeenCalled());await screen.findByText('All changes saved');await user.click(screen.getByRole('button',{name:'+ New template'}));await waitFor(()=>expect((screen.getByLabelText('Template name') as HTMLInputElement).value).toBe('New template'))})
 it('uses the saved source label in permanent headlines in the active meeting section',async()=>{api.getHeadlines.mockResolvedValue({rows:[{id:'permanent',permanent:true,body:'Weekly source review',createdByName:'Owner A',createdAt:'2026-11-12',type:'customer',readDate:'2026-11-10',sourceUrl:'https://example.com',sourceLabel:'Open report'}]});render(<L10 embedded section="headlines" companyId="second"/>);const section=await screen.findByLabelText('Permanent headlines');await within(section).findByText('Weekly source review');expect(within(section).getByRole('link',{name:'Open report'})).toBeTruthy();expect(api.getHeadlines).toHaveBeenCalledWith('second',false);expect(screen.queryByRole('button',{name:'Mark read'})).toBeNull()})
 it('uses owner groups and collapsed milestones in the active Rock review',async()=>{render(<L10 embedded section="rocks"/>);await screen.findByText('Example Rock');expect(document.querySelector('.meeting-rocks .rock-owner-group')).toBeTruthy();expect(screen.queryByText('Example milestone')).toBeNull();expect(screen.getByRole('button',{name:'Edit rock Example Rock'})).toBeTruthy()})
})

it('hides unassigned measurables and their empty sections only in live meeting scorecards',async()=>{api.getScorecard.mockResolvedValue({rows:[measurable,{...measurable,id:'unassigned',ownerId:'',title:'Unassigned number',group:'Unowned section',escalate:true}],periods:['2026-11-09'],currentPeriod:'2026-11-09'});const view=render(<Scorecard embedded ownedOnly/>);await screen.findByRole('button',{name:'Example measurable'});expect(screen.queryByText('Unassigned number')).toBeNull();expect(screen.queryByText('Unowned section')).toBeNull();expect(screen.queryByText(/missed goal/)).toBeNull();view.unmount();render(<Scorecard/>);await screen.findByRole('button',{name:'Unassigned number'})})
it('shows action item controls and statistics in meeting review without personal work',async()=>{api.getTodos.mockResolvedValue({rows:[{id:'private',personal:true,title:'Private work',status:'open',ownerName:'Owner A'}],trackRecord:{rows:[{id:'a',name:'Owner A',onTime:1,scored:2,unscored:0,rate:.5}]}});render(<L10 embedded section="todos" companyId="second"/>);await screen.findByText('50%');expect(api.getTodos).toHaveBeenCalledWith('second',false,'open','3m',true);expect(screen.queryByText('Private work')).toBeNull();expect(screen.getByRole('button',{name:'Overdue'})).toBeTruthy();expect(screen.getByRole('button',{name:'Last 3 months'})).toBeTruthy()})
it('keeps descriptive ranking options while showing only the number in the closed overlay',()=>{render(<IssuePriority issue={baseIssue} companyId="source" onSaved={()=>{}}/>);expect(document.querySelector('.rank-closed-value')?.textContent).toBe('5⌄');expect(screen.getByRole('option',{name:'5 — Highest'})).toBeTruthy()})

it('requires confirmation before ending a live meeting and keeps it running on cancel',async()=>{state.current.liveMeetings=true;const session={id:'live',companyId:'source',meetingId:'',date:'2026-11-12',title:'Example live meeting',hostId:'a',hostName:'Owner A',status:'running',activeIndex:0,activeStartedAt:Date.now(),startedAt:Date.now(),endedAt:null,sections:defaultLiveSections(),rev:1,participants:[],joined:true,canControl:true,serverNow:Date.now()};api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()});api.liveSessionAction.mockResolvedValue({...session,status:'ended'});render(<MemoryRouter><LiveMeetings companyId="source"/></MemoryRouter>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Open meeting'}));await user.click(screen.getByRole('button',{name:'End meeting'}));let dialog=screen.getByRole('dialog');expect(within(dialog).getByText(/All checked ordinary items visible in this meeting will be archived/)).toBeTruthy();expect(api.liveSessionAction).not.toHaveBeenCalled();await user.click(within(dialog).getByRole('button',{name:'Cancel'}));expect(screen.queryByRole('dialog')).toBeNull();expect(api.liveSessionAction).not.toHaveBeenCalled();await user.click(screen.getByRole('button',{name:'End meeting'}));dialog=screen.getByRole('dialog');await user.click(within(dialog).getByRole('button',{name:'End meeting'}));await waitFor(()=>expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'end'})))})

describe('compact meeting review comments',()=>{
 it('sorts permanent headlines independently by author and date',async()=>{const head={type:'customer',permanent:true,readDate:null,sourceUrl:'',rev:1};api.getHeadlines.mockResolvedValue({rows:[{...head,id:'a',body:'Older review',createdByName:'Zoe',createdAt:'2026-10-01'},{...head,id:'b',body:'Newer review',createdByName:'Amy',createdAt:'2026-11-01'}]});render(<Headlines embedded/>);await screen.findByText('Newer review');const labels=()=>Array.from(document.querySelectorAll('.permanent-headline>.rowitem__title-link')).map(node=>node.textContent);expect(labels()).toEqual(['Newer review','Older review']);const user=userEvent.setup();await user.selectOptions(screen.getByLabelText('Sort permanent headlines'),'oldest');expect(labels()).toEqual(['Older review','Newer review']);await user.selectOptions(screen.getByLabelText('Sort permanent headlines'),'author');expect(labels()).toEqual(['Newer review','Older review']);expect((screen.getByLabelText('Sort headlines') as HTMLSelectElement).value).toBe('newest')})
 it('places headline dates between the author and title without unread metadata',async()=>{api.getHeadlines.mockResolvedValue({rows:[{id:'news',body:'Short news',createdByName:'Owner A',createdAt:'2026-11-09',readDate:null,type:'customer'}]});render(<Headlines embedded/>);await screen.findByText('Short news');const row=document.querySelector('.headline-row')!;expect(row.querySelector('.rowitem__owner')?.nextElementSibling?.tagName).toBe('TIME');expect(row.querySelector('time')?.nextElementSibling?.classList.contains('rowitem__main')).toBe(true);expect(row.textContent).not.toContain('rolls forward');expect(row.querySelector('.rowitem__main > .rowitem__meta')).toBeNull()})
 it('uses plus and minus milestone controls',async()=>{render(<MemoryRouter><Rocks/></MemoryRouter>);await screen.findByText('Example Rock');expect(document.querySelector('.rock-group-toggle')).toBeTruthy();const user=userEvent.setup();const button=screen.getByRole('button',{name:'Show milestones'});expect(button.textContent?.trim()).toBe('+');await user.click(button);expect(screen.getByRole('button',{name:'Hide milestones'}).textContent?.trim()).toBe('−')})
 it('hides the page header and lobby introduction while a meeting is open',async()=>{state.current.liveMeetings=true;const session={id:'live',companyId:'source',meetingId:'',date:'2026-11-12',title:'Example live meeting',hostId:'a',hostName:'Owner A',status:'running',activeIndex:0,activeStartedAt:Date.now(),startedAt:Date.now(),endedAt:null,sections:defaultLiveSections(),rev:1,participants:[],joined:true,canControl:true,serverNow:Date.now()};api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()});render(<MemoryRouter><Meetings/></MemoryRouter>);const user=userEvent.setup();expect(screen.getByRole('heading',{name:'Meetings'})).toBeTruthy();await user.click(await screen.findByRole('button',{name:'Open meeting'}));await waitFor(()=>expect(screen.queryByRole('heading',{name:'Meetings'})).toBeNull());expect(screen.queryByText("Start or join your team's meeting. Only one live meeting can run per team.")).toBeNull();expect(screen.queryByRole('button',{name:'All meetings'})).toBeNull()})
 it('returns to the top-level Meetings lobby when the Meetings nav is clicked during conclusion',async()=>{
  state.current.liveMeetings=true
  const session={id:'live',companyId:'source',meetingId:'',date:'2026-11-12',title:'Example live meeting',hostId:'a',hostName:'Owner A',status:'ended' as const,activeIndex:0,activeStartedAt:null,startedAt:Date.now(),endedAt:Date.now(),sections:defaultLiveSections(),rev:1,participants:[],joined:true,canControl:true,serverNow:Date.now()}
  api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()})
  function MeetingsNav(){const navigate=useNavigate();return <NavLink to="/meetings" onClick={event=>{event.preventDefault();navigate('/meetings',{replace:true,state:{meetingsLobby:Date.now()}})}}>Meetings</NavLink>}
  render(<MemoryRouter initialEntries={['/meetings']}><MeetingsNav/><Routes><Route path="/meetings" element={<Meetings/>}/></Routes></MemoryRouter>)
  const user=userEvent.setup()
  await user.click(await screen.findByRole('button',{name:'Past meetings'}))
  await user.click(await screen.findByRole('button',{name:'View recap'}))
  await screen.findByRole('heading',{name:'Conclusion',level:3})
  expect(screen.queryByRole('heading',{name:'Meetings'})).toBeNull()
  await user.click(screen.getByRole('link',{name:'Meetings'}))
  await screen.findByRole('heading',{name:'Meetings'})
  expect(screen.getByRole('button',{name:'Start private meeting'})).toBeTruthy()
  expect(screen.queryByRole('heading',{name:'Conclusion',level:3})).toBeNull()
 })
})

describe('meeting Back button',()=>{
 const running=()=>({id:'back-session',companyId:'source',meetingId:'',date:'2026-11-12',title:'Example live meeting',hostId:'a',hostName:'Owner A',status:'running',activeIndex:1,activeStartedAt:Date.now(),startedAt:Date.now(),endedAt:null,sections:defaultLiveSections(),rev:2,participants:[],joined:true,canControl:true,serverNow:Date.now(),meetingTypeId:'l10'})
 it('returns to the previous saved agenda section and disables Back at the start',async()=>{state.current.liveMeetings=true;const session=running();api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()});api.liveSessionAction.mockResolvedValue({...session,activeIndex:0,rev:3});render(<LiveMeetings companyId="source"/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Open meeting'}));await user.click(screen.getByRole('button',{name:'Back'}));await waitFor(()=>expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'select',index:0,rev:2})));await waitFor(()=>expect((screen.getByRole('button',{name:'Back'}) as HTMLButtonElement).disabled).toBe(true))})
 it('uses the displayed order for legacy agendas and keeps a paused meeting paused',async()=>{state.current.liveMeetings=true;const session={...running(),meetingTypeId:undefined,status:'paused',activeStartedAt:null,activeIndex:3,sections:['segue','scorecard','rocks','headlines','todos','ids','conclude'].map(id=>({id,label:id,minutes:5,spentMs:1000}))};api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()});api.liveSessionAction.mockResolvedValue({...session,activeIndex:0,rev:3});render(<LiveMeetings companyId="source"/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Open meeting'}));await user.click(screen.getByRole('button',{name:'Back'}));await waitFor(()=>expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'select',index:0})));await screen.findByRole('button',{name:'Resume'})})
})

describe('member meeting and dashboard usability',()=>{
 const liveMember=()=>({id:'member-session',companyId:'source',meetingId:'',date:'2026-11-13',title:'Team meeting',hostId:'b',hostName:'Host',status:'running',activeIndex:0,activeStartedAt:Date.now(),startedAt:Date.now(),endedAt:null,sections:defaultLiveSections(),rev:2,participants:[{userId:'a',name:'Owner A',joinedAt:1,rating:null,updatedAt:1}],joined:true,canControl:false,canEnd:true,serverNow:Date.now(),meetingTypeId:'l10'})
 it('lets a member browse independently and return to the host without writing timer changes',async()=>{state.current.liveMeetings=true;api.getLiveSessions.mockResolvedValue({sessions:[liveMember()],serverNow:Date.now()});render(<LiveMeetings companyId="source"/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Open meeting'}));const agenda=within(screen.getByRole('complementary',{name:'Meeting agenda'}));await user.click(agenda.getByRole('button',{name:/Headlines/}));await screen.findByLabelText('Permanent headlines');expect(screen.getByText(/Browsing independently/)).toBeTruthy();expect(api.liveSessionAction).not.toHaveBeenCalled();await user.click(screen.getByRole('button',{name:'Follow host'}));await screen.findByRole('heading',{name:'Segue',level:2});expect(api.liveSessionAction).not.toHaveBeenCalled()})
 it('lets a joined member end only after confirming',async()=>{state.current.liveMeetings=true;const session=liveMember();api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()});api.liveSessionAction.mockResolvedValue({...session,status:'ended'});render(<MemoryRouter><LiveMeetings companyId="source"/></MemoryRouter>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Open meeting'}));expect(screen.queryByRole('button',{name:'Pause'})).toBeNull();await user.click(screen.getByRole('button',{name:'End meeting'}));expect(api.liveSessionAction).not.toHaveBeenCalled();await user.click(within(screen.getByRole('dialog')).getByRole('button',{name:'End meeting'}));await waitFor(()=>expect(api.liveSessionAction).toHaveBeenCalledWith(expect.objectContaining({command:'end'})))})
 it('shows Tangent immediately while its send request is still pending',async()=>{state.current.liveMeetings=true;const session=liveMember();api.getLiveSessions.mockResolvedValue({sessions:[session],serverNow:Date.now()});let finish!:(value:any)=>void;api.liveSessionAction.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve}));render(<LiveMeetings companyId="source"/>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Open meeting'}));await user.click(screen.getByRole('button',{name:'Tangent'}));expect(screen.getByText('Tangent called.')).toBeTruthy();expect(screen.getByTestId('tangent-fireworks')).toBeTruthy();await act(async()=>finish({...session,tangents:[{id:'saved',userId:'a',name:'Owner A',calledAt:Date.now()}]}));expect(screen.getAllByTestId('tangent-fireworks')).toHaveLength(1)})
 it('edits a milestone title on click and sends the Rock revision',async()=>{render(<MemoryRouter><Rocks/></MemoryRouter>);const user=userEvent.setup();await user.click(await screen.findByRole('button',{name:'Show milestones'}));await user.click(screen.getByRole('button',{name:'Edit milestone Example milestone'}));const dialog=within(screen.getByRole('dialog'));await user.clear(dialog.getByLabelText('Milestone'));await user.type(dialog.getByLabelText('Milestone'),'Updated milestone');await user.click(dialog.getByRole('button',{name:'Save milestone'}));await waitFor(()=>expect(api.saveMilestone).toHaveBeenCalledWith('rock',expect.objectContaining({id:'milestone',title:'Updated milestone'}),1))})
 it('offers all three creation types and only owners with access to the selected team',async()=>{state.current.teams={source:people,second:[{id:'other',name:'Other Member',displayName:'Other Member',email:''}]};render(<Headlines/>);const user=userEvent.setup();await user.click(screen.getByRole('button',{name:'+ Action Item'}));expect(screen.getByRole('dialog',{name:'New action item'})).toBeTruthy();expect(screen.getByRole('checkbox',{name:'Owner A'})).toBeTruthy();expect(screen.queryByRole('checkbox',{name:'Other Member'})).toBeNull();expect(screen.getByLabelText('Create in team')).toBeTruthy();await user.selectOptions(screen.getByLabelText('Create in team'),'second');expect(await screen.findByRole('checkbox',{name:'Other Member'})).toBeTruthy();expect(screen.queryByRole('checkbox',{name:'Owner A'})).toBeNull()})
})

it('saves headline completion without opening details and keeps the gray row visible',async()=>{
 api.getHeadlines.mockResolvedValue({rows:[{id:'news',body:'Team update',createdByName:'Owner A',createdAt:'2026-11-12',type:'customer',readDate:null}]});api.markHeadlineRead.mockResolvedValue({marked:1});
 render(<Headlines embedded/>);const checkbox=await screen.findByRole('checkbox',{name:'Complete headline: Team update'});await userEvent.setup().click(checkbox);
 await waitFor(()=>expect(api.markHeadlineRead).toHaveBeenCalledWith(['news'],false));expect((checkbox as HTMLInputElement).checked).toBe(true);expect(checkbox.closest('.headline-row')?.classList.contains('rowitem--done')).toBe(true);expect(screen.queryByRole('dialog')).toBeNull();
 await userEvent.setup().click(checkbox);await waitFor(()=>expect(api.markHeadlineRead).toHaveBeenCalledWith(['news'],true));expect((checkbox as HTMLInputElement).checked).toBe(false);
})

describe('issue links and compact rows',()=>{
 it('shows a safe link beside Solved and dates beside owners without repeated metadata',async()=>{
  api.getIssues.mockResolvedValue({rows:[{...baseIssue,sourceUrl:'https://example.com/context'}]})
  render(<Issues/>);const link=await screen.findByRole('link',{name:'Open Link'});expect(link.getAttribute('href')).toBe('https://example.com/context');expect(link.getAttribute('rel')).toContain('noopener');expect(link.closest('.issue-actions')).not.toBeNull();const row=link.closest('.issue-row')!;expect(row.querySelector('.rowitem__owner')?.nextElementSibling?.tagName).toBe('TIME');expect(row.querySelector('.issue-date')?.getAttribute('datetime')).toBe('2026-11-11');expect(row.textContent).not.toContain('Importance:');expect(row.querySelector('.rowitem__main > .rowitem__meta')).toBeNull()
 })
 it('saves and clears links from the inline editor and retains the revision',async()=>{
  api.getIssues.mockResolvedValue({rows:[{...baseIssue,sourceUrl:'https://example.com/old'}]});render(<Issues/>);const user=userEvent.setup();await screen.findByRole('button',{name:'Edit issue Zulu issue'});await user.click(screen.getAllByRole('button',{name:'Row actions'})[0]);await user.click(screen.getByRole('button',{name:'Edit inline'}));await user.clear(screen.getByLabelText('Link URL (optional)'));await user.type(screen.getByLabelText('Link URL (optional)'),'https://example.com/new');await user.click(screen.getByRole('button',{name:'Save issue'}));await waitFor(()=>expect(api.saveIssue).toHaveBeenCalledWith(expect.objectContaining({id:'one',rev:4,sourceUrl:'https://example.com/new'})))
 })
 it('validates links before modal saves and permits removal',async()=>{
  render(<IssueModal initial={{...baseIssue,sourceUrl:'https://example.com/old'}} companyId="source" team={people} term="short" defaultOwnerId="a" onClose={()=>{}} onSaved={()=>{}}/>);const user=userEvent.setup();const input=screen.getByLabelText('Link URL (optional)');await user.clear(input);await user.type(input,'javascript:alert(1)');await user.click(screen.getByRole('button',{name:'Save'}));await screen.findByText(/Use an http/);expect(api.saveIssue).not.toHaveBeenCalled();await user.clear(input);await user.click(screen.getByRole('button',{name:'Save'}));await waitFor(()=>expect(api.saveIssue).toHaveBeenCalledWith(expect.objectContaining({sourceUrl:'',rev:4})))
 })
})

describe('permanent issue sections',()=>{
 it('keeps independent sorting and person filters for both lists',async()=>{
 api.getIssues.mockResolvedValue({rows:[baseIssue,{...baseIssue,id:'permanent-a',title:'Recurring A',permanent:true,ownerId:'a',priority:1},{...baseIssue,id:'permanent-b',title:'Recurring B',permanent:true,ownerId:'b',priority:5}]});render(<Issues/>);await screen.findByRole('button',{name:'Edit issue Recurring A'});const user=userEvent.setup(),permanent=within(screen.getByRole('region',{name:'Permanent issues'})),fresh=within(screen.getByRole('region',{name:'New issues'}));expect(permanent.getAllByRole('button',{name:/^Edit issue /})[0].textContent).toBe('Recurring B');await user.click(permanent.getByRole('button',{name:'Importance'}));expect(permanent.getAllByRole('button',{name:/^Edit issue /})[0].textContent).toBe('Recurring A');await user.selectOptions(permanent.getByLabelText('Person'),'a');expect(permanent.queryByRole('button',{name:'Edit issue Recurring B'})).toBeNull();expect(fresh.getByRole('button',{name:'Edit issue Zulu issue'})).toBeTruthy();expect(api.saveIssue).not.toHaveBeenCalled()
 })
 it('creates permanent issues from their section and allows changing classification',async()=>{
 render(<Issues/>);const user=userEvent.setup();await user.click(screen.getByRole('button',{name:'Add permanent issue'}));expect((screen.getByLabelText('Permanent issue') as HTMLInputElement).checked).toBe(true);await user.type(screen.getByLabelText('Issue'),'Recurring issue');await user.click(screen.getByRole('button',{name:'Save'}));await waitFor(()=>expect(api.saveIssue).toHaveBeenCalledWith(expect.objectContaining({permanent:true,title:'Recurring issue'})))
 })
 it('provides sorting and creation in the new headline ribbon',async()=>{
 render(<Headlines/>);expect(screen.getByLabelText('Sort new headlines')).toBeTruthy();await userEvent.setup().click(screen.getByRole('button',{name:'Add new headline'}));expect((screen.getByLabelText('Permanent review item') as HTMLInputElement).checked).toBe(false)
 })
})

describe('headline detail body',()=>{
 it.each([false,true])('keeps detail text hidden until opened, permanent=%s',async(permanent)=>{
 api.getHeadlines.mockResolvedValue({rows:[{id:'detail-head',body:'Brief headline',details:'Private review detail\nSecond line',permanent,createdByName:'Owner A',ownerId:'a',readDate:null}]});render(<Headlines embedded/>);await screen.findByText('Brief headline');expect(screen.queryByText(/Private review detail/)).toBeNull();await userEvent.setup().click(screen.getByRole('button',{name:'Show details'}));expect(within(screen.getByRole('region',{name:/Details for/})).getByText(/Private review detail/)).toBeTruthy();expect(screen.queryByRole('dialog')).toBeNull();await userEvent.setup().click(screen.getByRole('button',{name:'Hide details'}));expect(screen.queryByText(/Private review detail/)).toBeNull()
 })
 it('saves and clears separate details while retaining the headline and revision',async()=>{
 const initial={id:'head',body:'Brief headline',details:'Old detail',rev:6,ownerId:'a',ownerName:'Owner A',type:'customer'} as any;api.saveHeadline.mockResolvedValue({});render(<HeadlineForm companyId="source" initial={initial} onDone={()=>{}}/>);const user=userEvent.setup();const field=screen.getByLabelText('Details (optional)');await user.clear(field);await user.type(field,'New detail');await user.click(screen.getByRole('button',{name:'Save headline'}));await waitFor(()=>expect(api.saveHeadline).toHaveBeenCalledWith(expect.objectContaining({id:'head',rev:6,body:'Brief headline',details:'New detail'})));cleanup();render(<HeadlineForm companyId="source" initial={initial} onDone={()=>{}}/>);await user.clear(screen.getByLabelText('Details (optional)'));await user.click(screen.getByRole('button',{name:'Save headline'}));await waitFor(()=>expect(api.saveHeadline).toHaveBeenLastCalledWith(expect.objectContaining({details:''})))
 })
})

describe('row edit dialogs',()=>{
 it('opens an action item from the owner area without toggling completion',async()=>{api.getTodos.mockResolvedValue({rows:[{id:'todo',title:'Row action',ownerId:'a',ownerName:'Owner A',status:'open',dueDate:'2099-01-01',description:'Notes',rev:2}]});render(<Todos/>);await screen.findByRole('button',{name:'Row action'});fireEvent.click(screen.getByRole('button',{name:'Row action'}).closest('.action-item-row')!.querySelector('.rowitem__owner')!);expect(screen.getByRole('dialog')).toBeTruthy();expect(screen.getByRole('button',{name:'Save'})).toBeTruthy()})
 it('opens issue and rock dialogs from their row background',async()=>{render(<Issues/>);const issue=await screen.findByRole('button',{name:'Edit issue Zulu issue'});fireEvent.click(issue.closest('.issue-row')!);expect(screen.getByRole('dialog')).toBeTruthy();cleanup();render(<MemoryRouter><Rocks/></MemoryRouter>);const rock=await screen.findByRole('button',{name:'Edit rock Example Rock'});fireEvent.click(rock.closest('.rock-row')!);expect(screen.getByRole('dialog')).toBeTruthy()})
 it('opens headline editing without running row actions',async()=>{api.getHeadlines.mockResolvedValue({rows:[{id:'head',body:'Row headline',createdByName:'Owner A',ownerId:'a',readDate:null}]});render(<Headlines/>);const title=await screen.findByRole('button',{name:'Open headline: Row headline'});fireEvent.click(title.closest('.headline-row')!);expect(screen.getByRole('dialog')).toBeTruthy();expect(screen.getByRole('button',{name:'Save headline'})).toBeTruthy();expect(api.markHeadlineRead).not.toHaveBeenCalled()})
})

describe('meeting attendee connection checks',()=>{
 const session=(status:string)=>({id:'presence-session',companyId:'source',title:'Example meeting',hostId:'a',hostName:'Owner A',meetingId:'',date:'2026-11-17',status,startedAt:Date.now(),endedAt:status==='ended'?Date.now():null,activeStartedAt:Date.now(),activeIndex:0,sections:defaultLiveSections(),rev:1,participants:[{userId:'a',name:'Owner A',joinedAt:Date.now(),updatedAt:Date.now(),rating:null}],joined:true,canControl:false,serverNow:Date.now()})
 it('reports only the selected joined meeting and leaves timer actions untouched',async()=>{state.current.liveMeetings=true;api.getLiveSessions.mockResolvedValue({sessions:[session('running')],serverNow:Date.now()});render(<LiveMeetings companyId="source" requestedSessionId="presence-session"/>);await screen.findByText('Meeting attendees');await waitFor(()=>expect(api.sendMeetingPresence).toHaveBeenCalledWith({companyId:'source',meetingId:undefined,date:undefined,sessionId:'presence-session'}));expect(api.liveSessionAction).not.toHaveBeenCalled()})
 it('does not send connection checks when reviewing an ended meeting',async()=>{state.current.liveMeetings=true;api.getLiveSessions.mockResolvedValue({sessions:[session('ended')],serverNow:Date.now()});render(<MemoryRouter><LiveMeetings companyId="source" requestedSessionId="presence-session"/></MemoryRouter>);await screen.findByText('Meeting attendees');expect(api.sendMeetingPresence).not.toHaveBeenCalled()})
})
