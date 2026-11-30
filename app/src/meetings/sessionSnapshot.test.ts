import {describe,it,expect} from 'vitest'
import type {LiveSessionView} from '../../../platform/liveSessionModel'
import {reconcileSessions} from './sessionSnapshot'

const session:LiveSessionView={id:'meeting-1',companyId:'team-1',title:'Weekly meeting',meetingId:'',date:'2026-11-30',hostId:'host',hostName:'Host',status:'running',startedAt:1000,endedAt:null,activeStartedAt:1000,activeIndex:0,sections:[{id:'check-in',kind:'segue',label:'Check-In',minutes:5,spentMs:0}],rev:1,joined:true,canControl:true,serverNow:1000,participants:[]}

describe('reconcileSessions',()=>{
 it('keeps the prior array and session references when only the server clock changes',()=>{
  const previous=[session]
  const result=reconcileSessions(previous,[{...session,serverNow:4000}])
  expect(result).toBe(previous)
  expect(result[0]).toBe(session)
 })

 it('replaces a session when its meeting state changes',()=>{
  const next={...session,activeIndex:1,rev:2}
  const result=reconcileSessions([session],[next])
  expect(result).not.toBe(session)
  expect(result[0]).toBe(next)
 })

 it('keeps unchanged session references when another session changes',()=>{
  const other={...session,id:'meeting-2'}
  const updated={...other,rev:2,status:'paused' as const}
  const result=reconcileSessions([session,other],[{...session,serverNow:4000},updated])
  expect(result[0]).toBe(session)
  expect(result[1]).toBe(updated)
 })
})
