import {describe,it,expect} from 'vitest'
import {reconcileRows,reconcileRowsSnapshot} from './reconcileRows'

describe('reconcileRows',()=>{
 it('keeps collection and row references when rows do not change',()=>{
  const previous=[{id:'one',title:'First'},{id:'two',title:'Second'}]
  const next=reconcileRows(previous,[{id:'one',title:'First'},{id:'two',title:'Second'}])
  expect(next).toBe(previous)
  expect(next[0]).toBe(previous[0])
 })

 it('reuses unchanged rows when one row changes',()=>{
  const previous=[{id:'one',title:'First'},{id:'two',title:'Second'}]
  const next=reconcileRows(previous,[{id:'one',title:'Updated'},{id:'two',title:'Second'}])
  expect(next).not.toBe(previous)
  expect(next[0]).not.toBe(previous[0])
  expect(next[1]).toBe(previous[1])
 })

 it('keeps row identity if the server changes row order',()=>{
  const previous=[{id:'one',title:'First'},{id:'two',title:'Second'}]
  const next=reconcileRows(previous,[{id:'two',title:'Second'},{id:'one',title:'First'}])
  expect(next).not.toBe(previous)
  expect(next[0]).toBe(previous[1])
  expect(next[1]).toBe(previous[0])
 })

 it('reuses aggregate data when its rows and fields do not change',()=>{
  const previous={periods:['week-1'],rows:[{id:'one',title:'First'}]}
  expect(reconcileRowsSnapshot(previous,{periods:['week-1'],rows:[{id:'one',title:'First'}]})).toBe(previous)
 })
})
