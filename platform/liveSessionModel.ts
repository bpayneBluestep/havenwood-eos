export interface LiveSection {id:string;label:string;minutes:number;spentMs:number;kind?:string;prompt?:string;issueTimerOffsetMs?:number}
export interface MeetingArchiveSource {kind:'meeting-end';sessionId:string;teamId:string;actorId:string;archivedAt:string;endedAt:number;policy:'checked-visible-v2'}
export interface LiveCompletionArchive {items?:{kind:string;id:string;title:string;ownerName:string;dueDate:string;archivedAt:string}[];archiveSource?:MeetingArchiveSource;policy?:string;headline:number;todo:number;issue:number;skipped:number;reasons?:Record<string,number>}
export interface LiveSession {completionArchive?:LiveCompletionArchive;teamContent?:boolean;previousSessionId?:string;supersededBy?:string;meetingTypeId?:string;meetingTypeName?:string;id:string;title:string;companyId:string;meetingId:string;date:string;hostId:string;hostName:string;status:'running'|'paused'|'ended';activeIndex:number;activeStartedAt:number|null;startedAt:number;endedAt:number|null;sections:LiveSection[];rev:number}
export interface LiveParticipant {lastSeenAt?:number;userId:string;name:string;joinedAt:number;rating:number|null;ratingMax?:number;updatedAt:number}
export interface LiveTangent {id:string;userId:string;name:string;calledAt:number}
export interface LiveSessionView extends LiveSession {tangents?:LiveTangent[];participants:LiveParticipant[];yourTacticalRating?:MeetingRatingChoices;tacticalRatingSummary?:MeetingRatingSummary;yourOneOnOneRating?:MeetingRatingChoices;oneOnOneRatingSummary?:MeetingRatingSummary;joined:boolean;canControl:boolean;canEnd?:boolean;issueTimerEnabled?:boolean;serverNow:number}

const tacticalRatingCategories = ['timeliness', 'personalFocus', 'l10Format', 'teamHealth', 'feeling'] as const
const oneOnOneRatingCategories = tacticalRatingCategories.filter(category => category !== 'l10Format')
export type MeetingRatingCategory = typeof tacticalRatingCategories[number]
type RatingValues<T> = Record<typeof oneOnOneRatingCategories[number], T> & {l10Format?: T}
export type MeetingRatingPoints = 0 | 1 | 2
export type MeetingRatingChoices = RatingValues<MeetingRatingPoints>
export type MeetingRatingFormat = 'tactical' | 'one-on-one'

export interface MeetingRatingSummary {
 count: number
 categoryAverages: RatingValues<number>
 composite: number
}

export interface LiveRating {
 rating: number
 tacticalRatingChoices?: MeetingRatingChoices
 oneOnOneRatingChoices?: MeetingRatingChoices
}

export interface StoredLiveParticipant extends LiveParticipant {
 tacticalRatingChoices?: MeetingRatingChoices
 oneOnOneRatingChoices?: MeetingRatingChoices
}

export function meetingRatingFormat(session: LiveSession): MeetingRatingFormat | undefined {
 if (session.meetingTypeId === 'l10' || (!session.meetingTypeId && (!session.meetingId || session.teamContent))) return 'tactical'
 if (session.meetingId && (!session.meetingTypeId || session.meetingTypeId === 'one-on-one')) return 'one-on-one'
}

export function meetingRatingCategories(format: MeetingRatingFormat): readonly MeetingRatingCategory[] {
 return format === 'tactical' ? tacticalRatingCategories : oneOnOneRatingCategories
}

export function meetingRatingMax(format: MeetingRatingFormat): number {
 return meetingRatingCategories(format).length * 2
}

export function liveRatingsOpen(session: LiveSession): boolean {
 const active = session.sections[session.activeIndex]
 return session.status === 'ended' || (active?.kind || active?.id) === 'conclude'
}

export function readMeetingRatingChoices(format: MeetingRatingFormat, input: unknown): MeetingRatingChoices | undefined {
 if (!input || typeof input !== 'object' || Array.isArray(input)) return
 const entries = Object.entries(input)
 const categories = meetingRatingCategories(format)
 if (entries.length !== categories.length) return
 if (!entries.every(([category, value]) => categories.some(key => key === category) && (value === 0 || value === 1 || value === 2))) return
 return Object.fromEntries(entries) as MeetingRatingChoices
}

export function participantRatingChoices(format: MeetingRatingFormat, participant?: StoredLiveParticipant): MeetingRatingChoices | undefined {
 return readMeetingRatingChoices(format, format === 'tactical' ? participant?.tacticalRatingChoices : participant?.oneOnOneRatingChoices)
}

export function meetingRatingTotal(choices: MeetingRatingChoices): number {
 return Object.values(choices).reduce<number>((total, points) => total + points, 0)
}

export function summarizeMeetingRatings(format: MeetingRatingFormat, participants: StoredLiveParticipant[]): MeetingRatingSummary | undefined {
 const ratings = participants.flatMap(participant => {
  const choices = participantRatingChoices(format, participant)
  return choices ? [choices] : []
 })
 const count = ratings.length
 if (!count) return

 const categoryAverages = Object.fromEntries(meetingRatingCategories(format).map(category => {
  const points = ratings.reduce((sum, choices) => sum + (choices[category] ?? 0), 0)
  return [category, points / count]
 })) as MeetingRatingSummary['categoryAverages']
 const composite = ratings.reduce((sum, choices) => sum + meetingRatingTotal(choices), 0) / count
 return {count, categoryAverages, composite}
}
export const defaultLiveSections=():LiveSection[]=>[
 {id:'segue',label:'Segue',minutes:5,spentMs:0},
 {id:'headlines',label:'Headlines',minutes:5,spentMs:0},
 {id:'todos',label:'Action Items',minutes:5,spentMs:0},
 {id:'scorecard',label:'Scorecard',minutes:5,spentMs:0},
 {id:'ids',label:'Issues',minutes:65,spentMs:0},
 {id:'conclude',label:'Conclusion',minutes:5,spentMs:0}]
export function liveSectionMs(session:LiveSession,index:number,now:number):number {
 return (session.sections[index]?.spentMs || 0)+(session.status==='running'&&session.activeIndex===index&&session.activeStartedAt!==null?Math.max(0,now-session.activeStartedAt):0)
}
export function liveTotalMs(session:LiveSession,now:number):number {
 return session.sections.reduce((total,_,index)=>total+liveSectionMs(session,index,now),0)
}

export function isLiveIssuesSection(section?: LiveSection): boolean {
 const kind = section?.kind || section?.id
 return kind === 'ids' || kind === 'issues'
}

export function issueDiscussionMs(session: LiveSession, index: number, now: number): number {
 const section = session.sections[index]
 if (session.status === 'ended' || !isLiveIssuesSection(section)) return 0
 return Math.max(0, liveSectionMs(session, index, now) - (section.issueTimerOffsetMs || 0))
}

export function issueDiscussionColor(elapsedMs: number): 'green' | 'yellow' | 'red' {
 if (elapsedMs > 5 * 60_000) return 'red'
 return elapsedMs >= 3 * 60_000 ? 'yellow' : 'green'
}

export function resetIssueDiscussionTimer(session: LiveSession, now: number): LiveSession {
 if (session.status === 'ended') throw new Error('This meeting has ended.')
 if (!isLiveIssuesSection(session.sections[session.activeIndex])) throw new Error('Open the Issues section to restart the timer.')
 const sections = session.sections.slice()
 sections[session.activeIndex] = {
  ...sections[session.activeIndex],
  issueTimerOffsetMs: liveSectionMs(session, session.activeIndex, now),
 }
 return {...session, sections, rev: session.rev + 1}
}

export function validateLiveTangent(session:LiveSession,actorId:string,participants:LiveParticipant[]):void {
 if(!participants.some(person=>person.userId===actorId))throw new Error('Join this meeting before calling a tangent.')
 if(session.status==='ended')throw new Error('This meeting has ended.')
}
export function changeLiveSection(session:LiveSession,actorId:string,command:string,now:number,index?:number,participants:LiveParticipant[]=[]):LiveSession {
 const joined=participants.some(person=>person.userId===actorId)
 if (command === 'resetIssueTimer') {
  if (!joined) throw new Error('Join this meeting to restart the issue timer.')
  return resetIssueDiscussionTimer(session, now)
 }
 if(actorId!==session.hostId&&!(joined&&['next','select','end'].includes(command)))throw new Error('Only the facilitator can pause or resume. Joined participants may navigate or end the meeting.')
 if(session.status==='ended')throw new Error('This meeting has ended.')
 const result={...session,sections:session.sections.map(section=>({...section})),rev:session.rev+1}
 function settle(){result.sections[result.activeIndex].spentMs=liveSectionMs(session,session.activeIndex,now);result.activeStartedAt=null}
 if(command==='pause'){if(session.status!=='running')throw new Error('The meeting is not running.');settle();result.status='paused'}
 else if(command==='resume'){if(session.status!=='paused')throw new Error('The meeting is not paused.');result.status='running';result.activeStartedAt=now}
 else if(command==='next'||command==='select'){
  const target=command==='next'?session.activeIndex+1:index
  if(target===undefined||!Number.isInteger(target)||target<0||target>=session.sections.length)throw new Error('Choose an agenda section.')
  settle();result.activeIndex=target;result.activeStartedAt=result.status==='running'?now:null
 }else if(command==='end'){settle();result.status='ended';result.endedAt=now}
 else throw new Error('Unknown meeting command.')
 return result
}
export function validateLiveRating(session:LiveSession,actorId:string,participants:LiveParticipant[],rating:unknown,choices?:unknown):LiveRating {
 if(!participants.some(person=>person.userId===actorId))throw new Error('Join this meeting before submitting a rating.')
 if(!liveRatingsOpen(session))throw new Error('Ratings open when the meeting reaches Conclude.')
 const format = meetingRatingFormat(session)
 if(format){
  const answers = readMeetingRatingChoices(format, choices)
  if(!answers)throw new Error(format === 'tactical'
   ? 'Select one answer in each of the five Tactical rating categories.'
   : 'Select one answer in each of the four one-on-one rating categories.')
  const rating = meetingRatingTotal(answers)
  return format === 'tactical' ? {rating, tacticalRatingChoices:answers} : {rating, oneOnOneRatingChoices:answers}
 }
 if(typeof rating!=='number'||!Number.isInteger(rating)||rating<1||rating>10)throw new Error('Choose a rating from 1 to 10.')
 return {rating}
}
export function uniqueLiveParticipants(session:LiveSession,rows:StoredLiveParticipant[]):StoredLiveParticipant[] {
 const people:StoredLiveParticipant[]=[{userId:session.hostId,name:session.hostName,joinedAt:session.startedAt,rating:null,updatedAt:session.startedAt}]
 for(const row of rows){const index=people.findIndex(person=>person.userId===row.userId);if(index<0)people.push({...row});else if(row.updatedAt>=people[index].updatedAt)people[index]={...row}}
 return people
}

/** A predecessor groups simultaneous start requests into one effective run. */
export function resolveTeamSessions<T extends LiveSession>(sessions:T[]):T[] {
 const groups:Record<string,T[]>={}
 for(const session of sessions){const key=session.previousSessionId===undefined?'legacy':'after:'+session.previousSessionId;(groups[key] || (groups[key]=[])).push(session)}
 const winners:Record<string,T>={}
 for(const key of Object.keys(groups)){const sorted=[...groups[key]].sort((a,b)=>a.startedAt-b.startedAt || (a.id<b.id?-1:a.id>b.id?1:0));winners[key]=key==='legacy'?sorted[sorted.length-1]:sorted[0]}
 function supersede(session:T,winner:T):T {
  const endedAt=Math.max(session.startedAt,winner.startedAt)
  return {...session,supersededBy:winner.id,status:'ended',endedAt,sections:session.sections.map((section,index)=>({...section,spentMs:liveSectionMs(session,index,endedAt)})),activeStartedAt:null}
 }
 let result=sessions.map(session=>{const winner=winners[session.previousSessionId===undefined?'legacy':'after:'+session.previousSessionId];return winner.id===session.id||session.status==='ended'?session:supersede(session,winner)})
 const active=result.filter(session=>session.status!=='ended').sort((a,b)=>b.startedAt-a.startedAt || (a.id<b.id?-1:1))
 if(active.length>1)result=result.map(session=>session.status!=='ended'&&session.id!==active[0].id?supersede(session,active[0]):session)
 return result
}

export function validateLivePresence(session:LiveSession,actorId:string,participants:LiveParticipant[]):void {
 if(session.status==='ended'||!participants.some(person=>person.userId===actorId))throw Error('Join an active meeting before sending a connection check.')
}

/** Only an explicit, completed End transition can supply archive provenance. */
export function meetingArchiveSource(session:LiveSession,actorId:string,archivedAt:string):MeetingArchiveSource {
 if(session.status!=='ended'||session.endedAt===null||!Number.isFinite(session.endedAt)||!session.id||!session.companyId||!actorId||!/^\d{4}-\d{2}-\d{2}$/.test(archivedAt))throw new Error('A completed meeting and archive actor are required.')
 return {kind:'meeting-end',sessionId:session.id,teamId:session.companyId,actorId,archivedAt,endedAt:session.endedAt,policy:'checked-visible-v2'}
}
