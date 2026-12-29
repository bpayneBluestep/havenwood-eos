import {describe,it,expect} from 'vitest'
import {defaultLiveSections,changeLiveSection,liveSectionMs,validateLiveRating,uniqueLiveParticipants,liveTotalMs,validateLiveTangent,meetingArchiveSource,issueDiscussionMs,issueDiscussionColor,summarizeMeetingRatings,meetingRatingMax} from './liveSessionModel'
import type {LiveSession} from './liveSessionModel'
const session=():LiveSession=>({id:'s',title:'Example meeting',companyId:'team',meetingId:'',date:'2026-11-12',hostId:'host',hostName:'Host',status:'running',activeIndex:0,activeStartedAt:1000,startedAt:1000,endedAt:null,sections:defaultLiveSections(),rev:1})
describe('live meeting timer',()=>{
 it('uses the six team sections in review order within 90 minutes',()=>{const sections=defaultLiveSections();expect(sections.map(s=>s.label)).toEqual(['Segue','Headlines','Action Items','Scorecard','Issues','Conclusion']);expect(sections.reduce((sum,s)=>sum+s.minutes,0)).toBe(90)})
 it('accumulates time separately for each section',()=>{const next=changeLiveSection(session(),'host','next',4000);expect(next.sections[0].spentMs).toBe(3000);expect(liveSectionMs(next,1,6500)).toBe(2500);expect(liveSectionMs(next,0,6500)).toBe(3000)})
 it('retains cumulative time when a facilitator returns to an earlier section',()=>{const next=changeLiveSection(session(),'host','next',4000);const back=changeLiveSection(next,'host','select',7000,0);expect(liveSectionMs(back,0,9000)).toBe(5000);expect(back.sections[1].spentMs).toBe(3000)})
 it('excludes paused time',()=>{const paused=changeLiveSection(session(),'host','pause',4000);expect(liveSectionMs(paused,0,9000)).toBe(3000);const resumed=changeLiveSection(paused,'host','resume',10000);expect(liveSectionMs(resumed,0,11000)).toBe(4000)})
 it('persists final totals and refuses further timer changes',()=>{const ended=changeLiveSection(session(),'host','end',6000);expect(ended.endedAt).toBe(6000);expect(liveSectionMs(ended,0,10000)).toBe(5000);expect(()=>changeLiveSection(ended,'host','next',11000)).toThrow('ended')})
 it('does not let a participant control the facilitator timer',()=>{expect(()=>changeLiveSection(session(),'attendee','end',5000)).toThrow('Only the facilitator')})
 it('lets joined participants move forward and back, but rejects an unjoined person',()=>{
  const people=[{userId:'member',name:'Member',joinedAt:1,rating:null,updatedAt:1}]
  const forward=changeLiveSection(session(),'member','next',4000,undefined,people)
  expect(forward.activeIndex).toBe(1)
  expect(forward.sections[0].spentMs).toBe(3000)
  const back=changeLiveSection(forward,'member','select',6000,0,people)
  expect(back.activeIndex).toBe(0)
  expect(()=>changeLiveSection(session(),'outsider','next',4000,undefined,people)).toThrow('facilitator')
  expect(()=>changeLiveSection(session(),'outsider','select',4000,1,people)).toThrow('facilitator')
  expect(()=>changeLiveSection(session(),'member','pause',4000,undefined,people)).toThrow('facilitator')
 })
 it('rejects unknown sections and commands without mutating the session',()=>{const original=session();expect(()=>changeLiveSection(original,'host','select',5000,100)).toThrow();expect(()=>changeLiveSection(original,'host','bad',5000)).toThrow();expect(original.sections[0].spentMs).toBe(0)})
})

describe('issue discussion timer', () => {
 const issues = 4
 const participants = [{userId:'member', name:'Member', joinedAt:1000, rating:null, updatedAt:1000}]

 it('starts at zero, freezes outside Issues and during a meeting pause, and clears at End', () => {
  const entered = changeLiveSection(session(), 'host', 'select', 3000, issues)
  expect(issueDiscussionMs(entered, issues, 3000)).toBe(0)
  const away = changeLiveSection(entered, 'host', 'select', 8000, 3)
  expect(issueDiscussionMs(away, issues, 12000)).toBe(5000)
  const returned = changeLiveSection(away, 'host', 'select', 13000, issues)
  expect(issueDiscussionMs(returned, issues, 15000)).toBe(7000)
  const paused = changeLiveSection(returned, 'host', 'pause', 15000)
  expect(issueDiscussionMs(paused, issues, 18000)).toBe(7000)
  const ended = changeLiveSection(paused, 'host', 'end', 20000)
  expect(issueDiscussionMs(ended, issues, 20000)).toBe(0)
  expect(liveSectionMs(ended, issues, 20000)).toBe(7000)
 })

 it('allows a joined non-facilitator to restart without changing agenda totals', () => {
  const entered = changeLiveSection(session(), 'host', 'select', 2000, issues)
  const reset = changeLiveSection(entered, 'member', 'resetIssueTimer', 8000, undefined, participants)
  expect(issueDiscussionMs(reset, issues, 8000)).toBe(0)
  expect(issueDiscussionMs(reset, issues, 9000)).toBe(1000)
  expect(liveSectionMs(reset, issues, 9000)).toBe(7000)
  expect(reset.rev).toBe(entered.rev + 1)
  expect(() => changeLiveSection(entered, 'outsider', 'resetIssueTimer', 8000, undefined, participants)).toThrow('Join')
  expect(() => changeLiveSection(session(), 'member', 'resetIssueTimer', 8000, undefined, participants)).toThrow('Open the Issues section')
 })

 it('uses green before three minutes, yellow through five, and red after five', () => {
  expect(issueDiscussionColor(179999)).toBe('green')
  expect(issueDiscussionColor(180000)).toBe('yellow')
  expect(issueDiscussionColor(300000)).toBe('yellow')
  expect(issueDiscussionColor(300001)).toBe('red')
 })
})
describe('joined participants and ratings',()=>{
 it('records the host and independent joins without duplicate people',()=>{const rows=[{userId:'second',name:'Second',joinedAt:2000,rating:null,updatedAt:2000},{userId:'third',name:'Third',joinedAt:3000,rating:null,updatedAt:3000}];expect(uniqueLiveParticipants(session(),rows).map(person=>person.userId)).toEqual(['host','second','third'])})
 it('keeps the latest personal rating and other participants',()=>{const rows=[{userId:'second',name:'Second',joinedAt:2000,rating:7,updatedAt:5000},{userId:'third',name:'Third',joinedAt:3000,rating:9,updatedAt:6000},{userId:'second',name:'Second',joinedAt:2000,rating:8,updatedAt:7000}];const people=uniqueLiveParticipants(session(),rows);expect(people).toHaveLength(3);expect(people.find(person=>person.userId==='second')?.rating).toBe(8);expect(people.find(person=>person.userId==='third')?.rating).toBe(9)})
 it('keeps single-number ratings for custom meetings at Conclusion and after End',()=>{const ready={...session(),meetingId:'private',meetingTypeId:'custom-private',activeIndex:5};const people=uniqueLiveParticipants(ready,[]);expect(validateLiveRating(ready,'host',people,10)).toEqual({rating:10});expect(validateLiveRating({...ready,status:'ended'},'host',people,1)).toEqual({rating:1})})
 it('rejects nonparticipants and early ratings',()=>{const current=session(),people=uniqueLiveParticipants(current,[]);expect(()=>validateLiveRating({...current,status:'ended'},'outsider',people,8)).toThrow('Join');expect(()=>validateLiveRating(current,'host',people,8)).toThrow('Conclude')})
 it.each([0,11,1.5,'8',null])('rejects invalid single-number rating %s',rating=>{const ended={...session(),meetingId:'private',meetingTypeId:'custom-private',status:'ended' as const};expect(()=>validateLiveRating(ended,'host',uniqueLiveParticipants(ended,[]),rating)).toThrow('1 to 10')})
})

describe('Tactical meeting ratings', () => {
 const example = {timeliness:2, personalFocus:1, l10Format:1, teamHealth:2, feeling:2}
 const ready = {...session(), meetingTypeId:'l10', activeIndex:5}
 const host = uniqueLiveParticipants(ready, [])

 it('matches the spreadsheet example and computes the result from the answers', () => {
  expect(validateLiveRating(ready,'host',host,10,example)).toEqual({rating:8,tacticalRatingChoices:example})
 })

 it.each([[0,0], [1,5], [2,10]])('scores five answers worth %i points as %i', (points,total) => {
  const choices = Object.fromEntries(Object.keys(example).map(category=>[category,points]))
  expect(validateLiveRating({...ready,status:'ended'},'host',host,undefined,choices).rating).toBe(total)
 })

 it.each([
  undefined,
  {timeliness:2, personalFocus:1, l10Format:1, teamHealth:2},
  {...example, feeling:'2'},
  {...example, feeling:3},
  {...example, extra:2},
  [2,1,1,2,2],
 ])('rejects incomplete or invalid answers even when a numeric total is supplied', choices => {
  expect(()=>validateLiveRating(ready,'host',host,8,choices)).toThrow('five Tactical rating categories')
 })

 it('applies to legacy unscheduled Tactical meetings and scheduled Tactical meetings', () => {
  expect(validateLiveRating({...ready,meetingTypeId:undefined},'host',host,undefined,example).rating).toBe(8)
  expect(validateLiveRating({...ready,meetingId:'scheduled'},'host',host,undefined,example).rating).toBe(8)
 })

 it('keeps the numeric rating for other saved meeting types', () => {
  expect(validateLiveRating({...ready,meetingTypeId:'custom-team'},'host',host,7)).toEqual({rating:7})
 })

 it('averages the five category scores and total from complete ratings only', () => {
  const rated = [
   {...host[0], ...validateLiveRating(ready,'host',host,undefined,example)},
   {userId:'member',name:'Member',joinedAt:2000,updatedAt:8000,rating:5,tacticalRatingChoices:{timeliness:0,personalFocus:2,l10Format:1,teamHealth:1,feeling:1} as const},
   {userId:'legacy',name:'Legacy',joinedAt:2100,updatedAt:8100,rating:10},
   {userId:'unrated',name:'Unrated',joinedAt:2200,updatedAt:2200,rating:null},
  ]
  expect(summarizeMeetingRatings('tactical',rated)).toEqual({
   count:2,
   categoryAverages:{timeliness:1,personalFocus:1.5,l10Format:1,teamHealth:1.5,feeling:1.5},
   composite:6.5,
  })
  expect(summarizeMeetingRatings('tactical',rated.slice(2))).toBeUndefined()
 })

 it('counts a revised rating once and includes zeroes', () => {
  const first = {...host[0], ...validateLiveRating(ready,'host',host,undefined,example)}
  const revised = {
   ...first, rating:0, updatedAt:first.updatedAt+1000,
   tacticalRatingChoices:{timeliness:0,personalFocus:0,l10Format:0,teamHealth:0,feeling:0} as const,
  }
  expect(summarizeMeetingRatings('tactical',uniqueLiveParticipants(ready,[first,revised]))).toEqual({
   count:1, categoryAverages:revised.tacticalRatingChoices, composite:0,
  })
 })
})

describe('one-on-one meeting ratings', () => {
 const ready = {...session(),meetingId:'private',meetingTypeId:'one-on-one',activeIndex:5}
 const host = uniqueLiveParticipants(ready, [])
 const answers = {timeliness:2,personalFocus:1,teamHealth:2,feeling:2} as const

 it('scores four categories out of eight in current and older one-on-ones', () => {
  expect(meetingRatingMax('one-on-one')).toBe(8)
  expect(validateLiveRating(ready,'host',host,10,answers)).toEqual({rating:7,oneOnOneRatingChoices:answers})
  expect(validateLiveRating({...ready,meetingTypeId:undefined,status:'ended'},'host',host,undefined,answers).rating).toBe(7)
 })

 it.each([undefined,{...answers,l10Format:2},{timeliness:1,personalFocus:2,feeling:1}])(
  'rejects a numeric-only rating, a Tactical rating, and missing answers', choices => {
   expect(()=>validateLiveRating(ready,'host',host,8,choices)).toThrow('four one-on-one rating categories')
  },
 )

 it('averages only complete four-category ratings', () => {
  const people = [
   {...host[0], ...validateLiveRating(ready,'host',host,undefined,answers)},
   {userId:'member',name:'Member',joinedAt:2000,updatedAt:8000,rating:4,oneOnOneRatingChoices:{timeliness:1,personalFocus:2,teamHealth:0,feeling:1} as const},
   {userId:'legacy',name:'Legacy',joinedAt:2100,updatedAt:8100,rating:9},
  ]
  expect(summarizeMeetingRatings('one-on-one',people)).toEqual({
   count:2,
   categoryAverages:{timeliness:1.5,personalFocus:1.5,teamHealth:1,feeling:1.5},
   composite:5.5,
  })
  expect(summarizeMeetingRatings('tactical',people)).toBeUndefined()
 })
})

describe('total active time and tangent calls',()=>{
 it('totals time across sections, pauses, revisits and ending',()=>{
  const next=changeLiveSection(session(),'host','next',4000)
  expect(liveTotalMs(next,6000)).toBe(5000)
  const pause=changeLiveSection(next,'host','pause',7000)
  expect(liveTotalMs(pause,20000)).toBe(6000)
  const resume=changeLiveSection(pause,'host','resume',21000)
  const back=changeLiveSection(resume,'host','select',23000,0)
  expect(liveTotalMs(back,25000)).toBe(10000)
  const end=changeLiveSection(back,'host','end',26000)
  expect(liveTotalMs(end,99000)).toBe(11000)
 })
 it('allows joined participants and hosts to call tangents while running or paused',()=>{
  const people=uniqueLiveParticipants(session(),[{userId:'guest',name:'Guest',joinedAt:2000,rating:null,updatedAt:2000}])
  expect(()=>validateLiveTangent(session(),'guest',people)).not.toThrow()
  expect(()=>validateLiveTangent({...session(),status:'paused'},'host',people)).not.toThrow()
 })
 it('rejects unjoined users and calls after the meeting ends',()=>{
  const people=uniqueLiveParticipants(session(),[])
  expect(()=>validateLiveTangent(session(),'outsider',people)).toThrow('Join')
  expect(()=>validateLiveTangent({...session(),status:'ended'},'host',people)).toThrow('ended')
 })
})

it('lets joined non-hosts end a meeting while keeping timer control host-only',()=>{const people=[{userId:'member',name:'Member',joinedAt:1,rating:null,updatedAt:1}];expect(changeLiveSection(session(),'member','end',6000,undefined,people).status).toBe('ended');expect(()=>changeLiveSection(session(),'member','pause',6000,undefined,people)).toThrow('facilitator');expect(()=>changeLiveSection(session(),'outsider','end',6000,undefined,people)).toThrow('facilitator')})

describe('meeting archive provenance',()=>{
 it('records the actual end session, team, actor and archive date',()=>{
  const ended=changeLiveSection(session(),'host','end',6000)
  expect(meetingArchiveSource(ended,'host','2026-11-18')).toEqual({kind:'meeting-end',sessionId:'s',teamId:'team',actorId:'host',archivedAt:'2026-11-18',endedAt:6000,policy:'checked-visible-v2'})
  expect(ended.completionArchive).toBeUndefined()
 })
 it('rejects running sessions and incomplete provenance without inventing values',()=>{
  expect(()=>meetingArchiveSource(session(),'host','2026-11-18')).toThrow()
  const ended=changeLiveSection(session(),'host','end',6000)
  expect(()=>meetingArchiveSource(ended,'','2026-11-18')).toThrow()
  expect(()=>meetingArchiveSource({...ended,endedAt:null},'host','2026-11-18')).toThrow()
 })
 it('keeps a saved archive list unchanged when sessions are read or resolved',()=>{
  const ended=changeLiveSection(session(),'host','end',6000)
  const item={kind:'todo',id:'item',title:'Example task',ownerName:'Example owner',dueDate:'2026-11-20',archivedAt:'2026-11-18'}
  ended.completionArchive={headline:0,todo:1,issue:0,skipped:0,items:[item],archiveSource:meetingArchiveSource(ended,'host','2026-11-18')}
  expect(liveTotalMs(ended,9000)).toBe(5000)
  expect(ended.completionArchive.items).toEqual([item])
 })
})
