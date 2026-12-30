import {expect,it} from 'vitest'
import {
  canAddTeamMembers,canCreateScorecardItem,canCreateTeamIn,defaultMemberPermissions,
  directoryPermissionUnits,parseMemberPermissions,updateMemberPermissions,
} from './memberPermissions'

const scopes={
  companies:[{id:'north',name:'North'}],
  teams:[{id:'team-a',name:'Team A'}],
  units:[{id:'unit-b',name:'Unit B'}],
}

it('keeps existing rights when a member has no custom permissions',()=>{
  const permissions=parseMemberPermissions('')
  expect(canCreateTeamIn(permissions,'north')).toBe(false)
  expect(canAddTeamMembers(permissions,{id:'team-a',homeId:'north'})).toBe(false)
  expect(directoryPermissionUnits(permissions,'unit-a')).toEqual([])
  expect(canCreateScorecardItem(permissions,'team-a')).toBe(true)
})

it('applies each permission only to its selected company, team, or unit',()=>{
  const current=defaultMemberPermissions()
  const permissions=updateMemberPermissions(current,{
    ...current,createTeamCompanyIds:['north'],addMemberTeamIds:['team-a'],
    viewOwnUnit:true,directoryUnitIds:['unit-b'],blockedScorecardTeamIds:['team-a'],
  },scopes)
  expect(canCreateTeamIn(permissions,'north')).toBe(true)
  expect(canCreateTeamIn(permissions,'south')).toBe(false)
  expect(canAddTeamMembers(permissions,{id:'team-a',homeId:'north'})).toBe(true)
  expect(canAddTeamMembers(permissions,{id:'team-b',homeId:'north'})).toBe(false)
  expect(canAddTeamMembers(permissions,{id:'team-a',homeId:'north',archivedAt:'2026-01-01'})).toBe(false)
  expect(canCreateScorecardItem(permissions,'team-a')).toBe(false)
  expect(canCreateScorecardItem(permissions,'team-b')).toBe(true)
  expect(directoryPermissionUnits(permissions,'unit-a')).toEqual(['unit-a','unit-b'])
})

it('lets administrators revoke rights and rejects stale revisions and unknown scopes',()=>{
  const current={...defaultMemberPermissions(),rev:1,addMemberCompanyIds:['north']}
  expect(canAddTeamMembers(current,{id:'new-team',homeId:'north'})).toBe(true)
  expect(updateMemberPermissions(current,{...current,addMemberCompanyIds:[]},scopes).addMemberCompanyIds).toEqual([])
  expect(()=>updateMemberPermissions(current,{...current,rev:0},scopes)).toThrow('Reload')
  expect(()=>updateMemberPermissions(current,{...current,createTeamCompanyIds:['south']},scopes)).toThrow('unavailable')
  expect(directoryPermissionUnits({...current,directoryUnitIds:['unit-b']},'unit-b')).toEqual([])
  expect(()=>parseMemberPermissions('{"rev":1}')).toThrow('Invalid member permissions')
  expect(canCreateScorecardItem(null,'team-a')).toBe(false)
})
