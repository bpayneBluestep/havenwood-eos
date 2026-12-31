import {describe,it,expect} from 'vitest'
import {canCreatorAddTeamMembers,canManageTeamMembers,canRemoveTeamMember,changeTeamAdmin,defaultTeamCreationCompanyId} from './teamAdministration'
const team={memberIds:['member','other'],adminIds:['member'],archivedAt:null}
describe('team administration permissions',()=>{
 it('requires both membership and a grant on an active team',()=>{
 expect(canManageTeamMembers(team,'member')).toBe(true)
 for(const row of [null,{...team,adminIds:[]},{...team,memberIds:[]},{...team,archivedAt:'2026-01-01'}])expect(canManageTeamMembers(row,'member')).toBe(false)
 expect(canManageTeamMembers(team,'other')).toBe(false)
 expect(canManageTeamMembers({...team,memberIds:['member'],adminIds:['other']},'member')).toBe(false)
 })
 it('grants only to current members and permits revocation',()=>{
 expect(changeTeamAdmin(team,'other',true,true)).toEqual(['member','other'])
 expect(()=>changeTeamAdmin(team,'outsider',true,true)).toThrow()
 expect(()=>changeTeamAdmin(team,'other',true,false)).toThrow()
 expect(()=>changeTeamAdmin({...team,archivedAt:'2026-01-01'},'other',true,true)).toThrow()
 expect(changeTeamAdmin(team,'member',false,false)).toEqual([])
 expect(team.adminIds).toEqual(['member'])
 })
 it('lets team admins remove another member only from their active team',()=>{
 expect(canRemoveTeamMember(team,'member','other',false)).toBe(true)
 expect(canRemoveTeamMember(team,'member','member',false)).toBe(false)
 expect(canRemoveTeamMember(team,'other','member',false)).toBe(false)
 expect(canRemoveTeamMember(team,'member','outsider',false)).toBe(false)
 expect(canRemoveTeamMember({...team,archivedAt:'2026-01-01'},'member','other',false)).toBe(false)
 expect(canRemoveTeamMember(team,'admin','member',true)).toBe(true)
 })
})

describe('default company for team creation',()=>{
 const first={id:'north-a',unitId:'north',active:true}
 const second={id:'north-b',unitId:'north',active:true}
 const away={id:'south-a',unitId:'south',active:true}

 it('uses the account company when the browser last selected another company',()=>{
  expect(defaultTeamCreationCompanyId('north',[away,first],away.id)).toBe(first.id)
  expect(defaultTeamCreationCompanyId('north',[away],away.id)).toBe('')
 })

 it('uses the existing default to resolve several home companies and otherwise requires a unique match',()=>{
  expect(defaultTeamCreationCompanyId('north',[first,second,away],second.id)).toBe(second.id)
  expect(defaultTeamCreationCompanyId('north',[first,second,away],away.id)).toBe('')
 })

 it('excludes inactive or archived home companies',()=>{
  expect(defaultTeamCreationCompanyId('north',[{...first,active:false},second],first.id)).toBe(second.id)
  expect(defaultTeamCreationCompanyId('north',[{...first,archivedAt:'2026-01-01'},away],first.id)).toBe('')
 })
})

it('lets a current creator add members only to their own active team in their default company',()=>{
 const created={kind:'custom',homeId:'home',creatorId:'employee',memberIds:['employee','colleague'],settings:{eosActive:true}}
 expect(canCreatorAddTeamMembers(created,'employee','home')).toBe(true)
 expect(canCreatorAddTeamMembers(created,'colleague','home')).toBe(false)
 expect(canCreatorAddTeamMembers(created,'employee','away')).toBe(false)
 expect(canCreatorAddTeamMembers({...created,kind:'company'},'employee','home')).toBe(false)
 expect(canCreatorAddTeamMembers({...created,memberIds:['colleague']},'employee','home')).toBe(false)
 expect(canCreatorAddTeamMembers({...created,archivedAt:'2026-01-01'},'employee','home')).toBe(false)
 expect(canCreatorAddTeamMembers({...created,settings:{eosActive:false}},'employee','home')).toBe(false)
 expect(canCreatorAddTeamMembers({...created,creatorId:undefined},'employee','home')).toBe(false)
})
