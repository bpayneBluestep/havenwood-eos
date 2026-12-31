export function canManageTeamMembers(team:any, personId:string):boolean {
 return !!team && !team.archivedAt && !!personId && Array.isArray(team.memberIds) && team.memberIds.indexOf(personId)>=0 && Array.isArray(team.adminIds) && team.adminIds.indexOf(personId)>=0
}
export function canRemoveTeamMember(team:any, actorId:string, targetId:string, systemAdmin:boolean):boolean {
 if(!team || team.archivedAt || !targetId || !Array.isArray(team.memberIds) || team.memberIds.indexOf(targetId)<0)return false
 if(systemAdmin)return true
 return actorId!==targetId && canManageTeamMembers(team,actorId)
}
export function changeTeamAdmin(team:any, personId:string, enabled:boolean, currentStaff:boolean):string[] {
 if(!team || team.archivedAt) throw Error('Select an active team.')
 if(enabled && (!currentStaff || team.memberIds.indexOf(personId)<0)) throw Error('Select a current member of this team.')
 const ids=(Array.isArray(team.adminIds)?team.adminIds:[]).filter((id:string)=>id!==personId)
 if(enabled)ids.push(personId)
 return ids
}
export function defaultTeamCreationCompanyId(
 unitId:string,
 companyTeams:{id:string;unitId:string;archivedAt?:string|null;active:boolean}[],
 preferredCompanyId:string,
):string {
 if(!unitId)return ''
 const ownCompanies=companyTeams.filter(team=>team.unitId===unitId&&team.active&&!team.archivedAt)
 const preferred=ownCompanies.find(team=>team.id===preferredCompanyId)
 return preferred?.id||(ownCompanies.length===1?ownCompanies[0].id:'')
}

export function canCreatorAddTeamMembers(
 team:{kind:string;homeId:string;creatorId?:string;memberIds:string[];archivedAt?:string|null;settings:{eosActive:boolean}}|null,
 actorId:string,
 defaultCompanyId:string,
):boolean {
 return !!team&&!!actorId&&!!defaultCompanyId&&team.kind==='custom'&&team.homeId===defaultCompanyId&&
  !team.archivedAt&&team.settings.eosActive&&team.creatorId===actorId&&team.memberIds.includes(actorId)
}
