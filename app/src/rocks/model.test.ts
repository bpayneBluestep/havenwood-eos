import {describe,it,expect} from 'vitest'
import {groupRocks,milestoneStatus,rockDueDateForQuarter} from './model'
import type {Rock,Milestone} from '../api'
describe('owner segments and milestone migration',()=>{
 it('groups by identity, keeps empty team members and separates unassigned',()=>{const rows=[{id:'r1',ownerId:'a'},{id:'r2',ownerId:'a'},{id:'r3',ownerId:'',ownerName:''},{id:'r4',ownerId:'other',ownerName:'External owner'}] as Rock[];const groups=groupRocks(rows,[{id:'a',name:'Alex'},{id:'b',name:'Blair'}]);expect(groups.find(group=>group.id==='a')?.rocks.map(rock=>rock.id)).toEqual(['r1','r2']);expect(groups.find(group=>group.id==='b')?.rocks).toEqual([]);expect(groups.at(-1)?.name).toBe('Unassigned');expect(groups.find(group=>group.id==='other')?.rocks[0].id).toBe('r4')})
 it('maps old done flags without rewriting data',()=>{expect(milestoneStatus({done:true} as Milestone)).toBe('complete');expect(milestoneStatus({done:false} as Milestone)).toBe('not_started')})
 it('keeps blocked and in-progress distinct, with completion authoritative',()=>{expect(milestoneStatus({done:false,status:'blocked'} as Milestone)).toBe('blocked');expect(milestoneStatus({done:false,status:'in_progress'} as Milestone)).toBe('in_progress');expect(milestoneStatus({done:true,status:'blocked'} as Milestone)).toBe('complete')})
})
describe('rockDueDateForQuarter',()=>{
 it('uses calendar quarter ends when the fiscal year starts in January',()=>{
  expect(rockDueDateForQuarter('2027-Q1')).toBe('2027-03-31')
  expect(rockDueDateForQuarter('2027-Q2',1)).toBe('2027-06-30')
  expect(rockDueDateForQuarter('2027-Q3',1)).toBe('2027-09-30')
  expect(rockDueDateForQuarter('2026-Q4',1)).toBe('2026-12-31')
 })
 it('shifts quarter ends for a July fiscal year start',()=>{
  expect(rockDueDateForQuarter('2027-Q1',7)).toBe('2027-09-30')
  expect(rockDueDateForQuarter('2027-Q2',7)).toBe('2027-12-31')
  expect(rockDueDateForQuarter('2027-Q3',7)).toBe('2028-03-31')
  expect(rockDueDateForQuarter('2027-Q4',7)).toBe('2028-06-30')
 })
 it('rejects malformed quarter keys',()=>{
  expect(rockDueDateForQuarter('')).toBeNull()
  expect(rockDueDateForQuarter('2027-Q5')).toBeNull()
 })
})
