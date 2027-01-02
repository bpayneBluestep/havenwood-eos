import {expect,it} from 'vitest'
import {currentReportingPairs,meetingGuideManager,validateWorkGuide} from './workGuide'
import type {AssignmentRecord,SeatData,SeatRecord} from './accountability'
import {profileWithoutWorkGuide,saveMemberProfile} from './memberProfile'

const date='2026-12-28'
const seat=(id:string,parentSeatId=''):SeatRecord=>({id,companyId:'org',data:{state:'filled',parentSeatId} as SeatData})
const assignment=(seatId:string,personId:string,dates:Partial<AssignmentRecord['data']>={}):AssignmentRecord=>({
  id:seatId+personId,companyId:'org',data:{seatId,personId,startDate:date,endDate:null,...dates},
})

it('uses occupied reporting seats and the meeting date to label the two participants',()=>{
  const seats=[seat('lead'),seat('report','lead')]
  const assigned=[assignment('lead','former',{startDate:'2026-12-01',endDate:date}),assignment('lead','manager'),assignment('report','employee')]
  const pairs=currentReportingPairs(seats,assigned,date)
  expect(pairs).toEqual([{managerId:'manager',employeeId:'employee'}])
  expect(meetingGuideManager(['employee','manager'],pairs)).toBe('manager')
  expect(meetingGuideManager(['employee','former'],pairs)).toBeUndefined()
  expect(currentReportingPairs(seats,assigned.concat(assignment('lead','other')),date)).toEqual([])
  expect(meetingGuideManager(['employee','manager','other'],pairs)).toBeUndefined()
})

it('accepts optional text, preserves formatting, and rejects invalid answers',()=>{
  expect(validateWorkGuide({iConnect:' 5 ',bigFive:' ',purpose:'First line\nSecond line',unexpected:'ignore'}))
    .toEqual({iConnect:'5',purpose:'First line\nSecond line'})
  expect(()=>validateWorkGuide({attachmentStyle:3})).toThrow('text answer')
  expect(()=>validateWorkGuide({purpose:'x'.repeat(2001)})).toThrow('2000')
})

it('keeps the guide on old profile saves, permits clearing it, and omits it from profile summaries',()=>{
  const base={preferredName:'Alex',photo:''}
  const saved=saveMemberProfile(undefined,{...base,workGuide:{purpose:'Help others'}},0,date)
  const updated=saveMemberProfile(saved,{...base,initials:'AE'},1,date)
  expect(updated.workGuide).toEqual(saved.workGuide)
  expect(profileWithoutWorkGuide(updated)).not.toHaveProperty('workGuide')
  expect(saveMemberProfile(updated,{...base,workGuide:{}},2,date).workGuide).toEqual({})
  expect(()=>saveMemberProfile(updated,{...base,workGuide:{}},1,date)).toThrow('Reload')
})
