import {getMeeting,getMeetingCheckIns,getMeetings} from '../api'
import type {Meeting,MeetingCheckIn} from '../api'
import {todayIso} from '../lib/ui'

function isPrivateOneOnOne(meeting:Meeting):boolean{
  if(meeting.archivedAt)return false
  if(meeting.meetingTypeId)return meeting.meetingTypeId==='one-on-one'
  return meeting.title.trim().toLowerCase()==='one-on-one'
}

function newerCheckIn(next:MeetingCheckIn,current:MeetingCheckIn):boolean{
  return next.occurrenceDate>current.occurrenceDate||(next.occurrenceDate===current.occurrenceDate&&next.updatedAt>current.updatedAt)
}

export async function latestTeamHeadHeartHands(companyId:string,today=todayIso()):Promise<MeetingCheckIn[]>{
  const {rows}=await getMeetings(companyId)
  const meetings=rows.filter(isPrivateOneOnOne)
  const collected:MeetingCheckIn[]=[]
  await Promise.all(meetings.map(async meeting=>{
    const detail=await getMeeting(meeting.id)
    const dates=detail.occurrences.filter(occurrence=>!occurrence.cancelled&&occurrence.date<=today).map(occurrence=>occurrence.date)
    const pages=await Promise.all(dates.map(date=>getMeetingCheckIns(meeting.id,date)))
    for(const page of pages)collected.push(...page)
  }))
  const latest=new Map<string,MeetingCheckIn>()
  for(const row of collected){
    const current=latest.get(row.ownerId)
    if(!current||newerCheckIn(row,current))latest.set(row.ownerId,row)
  }
  return [...latest.values()].sort((a,b)=>a.ownerName.localeCompare(b.ownerName)||a.ownerId.localeCompare(b.ownerId))
}
