export interface PermissionChoice {id:string;name:string}

export interface MemberPermissions {
  rev:number
  createTeamCompanyIds:string[]
  addMemberCompanyIds:string[]
  addMemberTeamIds:string[]
  viewOwnUnit:boolean
  directoryUnitIds:string[]
  blockedScorecardTeamIds:string[]
}

export interface PermissionScopes {
  companies:PermissionChoice[]
  teams:PermissionChoice[]
  units:PermissionChoice[]
}

export function defaultMemberPermissions():MemberPermissions {
  return {rev:0,createTeamCompanyIds:[],addMemberCompanyIds:[],addMemberTeamIds:[],viewOwnUnit:false,directoryUnitIds:[],blockedScorecardTeamIds:[]}
}

function selection(value:unknown, options?:PermissionChoice[], previous:string[]=[]):string[] {
  if(!Array.isArray(value)||value.length>1000||value.some(id=>typeof id!=='string'||!id||id.length>120)){
    throw new Error('Select valid companies, teams, and units.')
  }
  if(options){
    const available=new Set([...options.map(option=>option.id),...previous])
    if(value.some(id=>!available.has(id)))throw new Error('One or more selections are unavailable. Reload permissions and try again.')
  }
  return Array.from(new Set<string>(value)).sort()
}

function readPermissions(value:unknown, scopes?:PermissionScopes, previous?:MemberPermissions):MemberPermissions {
  const input=value as Partial<MemberPermissions>|null
  if(!input||typeof input!=='object'||!Number.isSafeInteger(input.rev)||Number(input.rev)<0||typeof input.viewOwnUnit!=='boolean'){
    throw new Error('Invalid member permissions.')
  }
  return {
    rev:Number(input.rev),
    createTeamCompanyIds:selection(input.createTeamCompanyIds,scopes?.companies,previous?.createTeamCompanyIds),
    addMemberCompanyIds:selection(input.addMemberCompanyIds,scopes?.companies,previous?.addMemberCompanyIds),
    addMemberTeamIds:selection(input.addMemberTeamIds,scopes?.teams,previous?.addMemberTeamIds),
    viewOwnUnit:input.viewOwnUnit,
    directoryUnitIds:selection(input.directoryUnitIds,scopes?.units,previous?.directoryUnitIds),
    blockedScorecardTeamIds:selection(input.blockedScorecardTeamIds,scopes?.teams,previous?.blockedScorecardTeamIds),
  }
}

export function parseMemberPermissions(raw:string|null):MemberPermissions {
  return raw ? readPermissions(JSON.parse(raw)) : defaultMemberPermissions()
}

export function updateMemberPermissions(current:MemberPermissions, input:unknown, scopes:PermissionScopes):MemberPermissions {
  const next=readPermissions(input,scopes,current)
  if(next.rev!==current.rev)throw new Error('Reload permissions before saving.')
  return {...next,rev:current.rev+1}
}

export function canCreateTeamIn(permissions:MemberPermissions|null, companyId:string):boolean {
  return permissions?.createTeamCompanyIds.includes(companyId)===true
}

export function canAddTeamMembers(permissions:MemberPermissions|null, team:{id:string;homeId:string;archivedAt?:unknown}):boolean {
  return !team.archivedAt&&(permissions?.addMemberTeamIds.includes(team.id)===true||permissions?.addMemberCompanyIds.includes(team.homeId)===true)
}

export function directoryPermissionUnits(permissions:MemberPermissions|null, ownUnitId:string):string[] {
  if(!permissions)return []
  const otherUnits=permissions.directoryUnitIds.filter(id=>id!==ownUnitId)
  return permissions.viewOwnUnit&&ownUnitId?[ownUnitId,...otherUnits]:otherUnits
}

export function canCreateScorecardItem(permissions:MemberPermissions|null, teamId:string):boolean {
  return !!permissions&&!permissions.blockedScorecardTeamIds.includes(teamId)
}
