import {defaultLiveSections} from './liveSessionModel'
import type {LiveSection} from './liveSessionModel'
export interface MeetingType {id:string;name:string;scope:'team'|'private';templateId?:string;templateOnly?:boolean;shared?:boolean;sections:LiveSection[]}
export interface MeetingTypeCatalog {rev:number;l10Rev?:number;templateRev?:number;types:MeetingType[]}
export interface MeetingTemplateAssignments {rev:number;templateByType:Record<string,string>}
export interface MeetingTemplateResolutionInput {
 types:MeetingType[];
 organizationDefaults?:MeetingTemplateAssignments|null;
 teamOverrides?:MeetingTemplateAssignments|null;
 meetingTemplateId?:string|null;
 seriesTemplateId?:string|null;
}
export interface MeetingTemplateResolution {type:MeetingType;template:MeetingType;source:'series'|'meeting'|'team'|'organization'|'legacy'}
export const sectionKinds=['segue','headlines','todos','scorecard','rocks','vision','ids','conclude','notes']
export function defaultMeetingTypes():MeetingType[] {return [
 {id:'l10',name:'Tactical',scope:'team',templateId:'l10',sections:defaultLiveSections().map(section=>({...section,kind:section.id,prompt:''}))},
 {id:'one-on-one',name:'One-on-one',scope:'private',templateId:'one-on-one',sections:[{id:'check-in',kind:'segue',label:'Check-in',minutes:5,spentMs:0,prompt:'Share a personal and professional update.'},{id:'headlines',kind:'headlines',label:'Headlines',minutes:5,spentMs:0,prompt:'Review permanent and new headlines.'},{id:'scorecard',kind:'scorecard',label:'Scorecard',minutes:5,spentMs:0,prompt:'Review the scorecard items selected for this one-on-one.'},{id:'actions',kind:'todos',label:'Action Items',minutes:10,spentMs:0,prompt:''},{id:'discussion',kind:'notes',label:'Discussion',minutes:25,spentMs:0,prompt:'Discuss progress, concerns, and support needed.'},{id:'conclusion',kind:'conclude',label:'Conclusion',minutes:5,spentMs:0,prompt:'Confirm next steps and rate the meeting.'}]}
]}
export function validateMeetingTypes(input:unknown):MeetingType[] {
 if(!Array.isArray(input)||input.length<2||input.length>20)throw new Error('Keep 2 to 20 meeting types, including Tactical and One-on-one.')
 const ids:string[]=[],names:string[]=[]
 const types=input.map(value=>{
  if(!value||typeof value.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(value.id)||ids.includes(value.id))throw new Error('Each meeting type needs a unique ID.')
  ids.push(value.id)
  if(typeof value.name!=='string'||!value.name.trim()||value.name.trim().length>80||names.includes(value.name.trim().toLowerCase()))throw new Error('Use a different name for each meeting type (up to 80 characters).')
  names.push(value.name.trim().toLowerCase())
  if(value.scope!=='team'&&value.scope!=='private')throw new Error('Choose team or private visibility.')
  if(!Array.isArray(value.sections)||value.sections.length<1||value.sections.length>20)throw new Error('Each agenda needs 1 to 20 sections.')
  const sectionIds:string[]=[]
  const sections:LiveSection[]=value.sections.map((section:any)=>{
   if(!section||typeof section.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(section.id)||sectionIds.includes(section.id))throw new Error('Each agenda section needs a unique ID.')
   sectionIds.push(section.id)
   if(typeof section.label!=='string'||!section.label.trim()||section.label.trim().length>120)throw new Error('Each section needs a name (up to 120 characters).')
   if(!Number.isInteger(section.minutes)||section.minutes<1||section.minutes>240)throw new Error('Section time must be a whole number from 1 to 240 minutes.')
   if(!sectionKinds.includes(section.kind))throw new Error('Choose supported section content.')
   if(section.prompt!==undefined&&(typeof section.prompt!=='string'||section.prompt.length>2000))throw new Error('Section prompts must be 2000 characters or fewer.')
   return {id:section.id,label:section.label.trim(),kind:section.kind,minutes:section.minutes,prompt:section.prompt || '',spentMs:0}
  })
  if(sections.filter(section=>section.kind==='conclude').length!==1||sections[sections.length-1].kind!=='conclude')throw new Error('Keep exactly one Conclusion section, at the end.')
  if(sections.reduce((sum,section)=>sum+section.minutes,0)>480)throw new Error('An agenda cannot exceed 480 minutes.')
  if(value.shared!==undefined&&typeof value.shared!=='boolean')throw new Error('Choose a valid template availability.')
  if(value.shared&&(value.id==='l10'||value.id==='one-on-one'))throw new Error('Use a copy to share a built-in template.')
  const templateId=typeof value.templateId==='string'&&value.templateId?value.templateId:value.id
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(templateId))throw new Error('Choose a valid meeting template.')
  if(value.templateOnly!==undefined&&typeof value.templateOnly!=='boolean')throw new Error('Choose a valid template setting.')
  return {id:value.id,name:value.name.trim(),scope:value.scope as 'team'|'private',templateId,...(value.templateOnly?{templateOnly:true}:{}),...(value.shared?{shared:true}:{}),sections}
 })
 const idsSet=new Set(types.map(type=>type.id))
 if(types.some(type=>!idsSet.has(type.templateId||type.id)))throw new Error('Each meeting type must use an available meeting template.')
 if(!types.some(type=>type.id==='l10'&&type.scope==='team'&&!type.templateOnly)||!types.some(type=>type.id==='one-on-one'&&type.scope==='private'&&!type.templateOnly))throw new Error('Keep Tactical as a team type and One-on-one as a private type.')
 return types
}

export interface SharedL10 {rev:number;type:MeetingType}
export function withSharedL10(catalog:MeetingTypeCatalog,shared?:SharedL10|null):MeetingTypeCatalog {
 return {...catalog,l10Rev:shared?.rev||0,types:catalog.types.map(type=>{const current=type.id==='l10'&&shared?shared.type:type;return current.id==='l10'&&/^(L10|Level 10)$/.test(current.name)?{...current,name:'Tactical'}:current})}
}
export function changedSharedL10(current:MeetingTypeCatalog,input:MeetingTypeCatalog):MeetingType|null {
 if((input.l10Rev||0)!==(current.l10Rev||0))throw new Error('The shared Tactical format changed. Reload before saving.')
 const next=validateMeetingTypes(input.types).find(type=>type.id==='l10')!
 const before=validateMeetingTypes(current.types).find(type=>type.id==='l10')!
 return JSON.stringify(next)===JSON.stringify(before)?null:next
}

export interface SharedTemplates {rev:number;types:MeetingType[]}
export function withSharedTemplates(catalog:MeetingTypeCatalog,library?:SharedTemplates|null):MeetingTypeCatalog {
 const shared=library?.types||[]
 return {...catalog,templateRev:library?.rev||0,types:[...catalog.types.filter(type=>!type.shared&&!shared.some(item=>item.id===type.id)),...shared]}
}
export function changedSharedTemplates(current:MeetingTypeCatalog,input:MeetingTypeCatalog):MeetingType[]|null {
 if((input.templateRev||0)!==(current.templateRev||0))throw new Error('Shared meeting templates changed. Reload before saving.')
 const next=validateMeetingTypes(input.types).filter(type=>type.shared)
 const previous=validateMeetingTypes(current.types).filter(type=>type.shared)
 return JSON.stringify(next)===JSON.stringify(previous)?null:next
}

/** Validate saved organization defaults or explicit team overrides against the active catalog. */
export function validateMeetingTemplateAssignments(input:unknown,types:MeetingType[]):MeetingTemplateAssignments {
 if(!input||typeof input!=='object')throw new Error('Meeting template assignments are required.')
 const value=input as any
 if(!Number.isInteger(value.rev)||value.rev<0)throw new Error('Meeting template assignments need a valid revision.')
 if(!value.templateByType||typeof value.templateByType!=='object'||Array.isArray(value.templateByType))throw new Error('Meeting template assignments need a template map.')
 const meetingTypes=types.filter(type=>!type.templateOnly)
 const typeIds=new Set(meetingTypes.map(type=>type.id))
 const templateIds=new Set(types.map(type=>type.id))
 const templateByType:Record<string,string>={}
 Object.keys(value.templateByType).forEach(typeId=>{
  const templateId=value.templateByType[typeId]
  if(!typeIds.has(typeId))throw new Error('Assignments can only use saved meeting types.')
  if(typeof templateId!=='string'||!templateIds.has(templateId))throw new Error('Each assignment must use an available meeting template.')
  templateByType[typeId]=templateId
 })
 return {rev:value.rev,templateByType}
}

/** Capture the current effective team choices before defaults move to organization scope. */
export function migrateLegacyTeamTemplateOverrides(types:MeetingType[],organizationDefaults:MeetingTemplateAssignments):MeetingTemplateAssignments {
 const defaults=validateMeetingTemplateAssignments(organizationDefaults,types)
 const templateByType:Record<string,string>={}
 types.filter(type=>!type.templateOnly).forEach(type=>{
  const legacyId=type.templateId||type.id
  const orgId=defaults.templateByType[type.id]
  if(orgId&&orgId!==legacyId)templateByType[type.id]=legacyId
 })
 return {rev:0,templateByType}
}

/** Seed new organization defaults from existing effective assignments without changing them. */
export function initializeOrganizationTemplateDefaults(types:MeetingType[],current?:MeetingTemplateAssignments|null):MeetingTemplateAssignments {
 const existing=current?validateMeetingTemplateAssignments(current,types):{rev:0,templateByType:{}}
 const templateByType:Record<string,string>={...existing.templateByType}
 types.filter(type=>!type.templateOnly).forEach(type=>{
  if(!Object.prototype.hasOwnProperty.call(templateByType,type.id))templateByType[type.id]=type.templateId||type.id
 })
 return {rev:existing.rev,templateByType}
}

/** Apply one template to selected meeting types, for individual or bulk assignment. */
export function assignMeetingTemplate(current:MeetingTemplateAssignments,typeIds:string[],templateId:string,types:MeetingType[]):MeetingTemplateAssignments {
 const assignments=validateMeetingTemplateAssignments(current,types)
 const templateIds=new Set(types.map(type=>type.id))
 const meetingTypeIds=new Set(types.filter(type=>!type.templateOnly).map(type=>type.id))
 if(!templateIds.has(templateId))throw new Error('Choose an available meeting template.')
 if(!typeIds.length||typeIds.some(typeId=>!meetingTypeIds.has(typeId)))throw new Error('Choose one or more saved meeting types.')
 const templateByType:Record<string,string>={...assignments.templateByType}
 typeIds.forEach(typeId=>{templateByType[typeId]=templateId})
 return {rev:assignments.rev+1,templateByType}
}

/** Add or clear one explicit team override. Clearing it restores organization fallback. */
export function setTeamMeetingTemplateOverride(current:MeetingTemplateAssignments,typeId:string,templateId:string|null,types:MeetingType[]):MeetingTemplateAssignments {
 const assignments=validateMeetingTemplateAssignments(current,types)
 const meetingType=types.find(type=>type.id===typeId&&!type.templateOnly)
 if(!meetingType)throw new Error('Choose a saved meeting type.')
 const templateByType:Record<string,string>={...assignments.templateByType}
 if(templateId===null)delete templateByType[typeId]
 else {
  if(!types.some(type=>type.id===templateId))throw new Error('Choose an available meeting template.')
  templateByType[typeId]=templateId
 }
 return {rev:assignments.rev+1,templateByType}
}

/** Resolve the template for a meeting, using explicit local overrides before shared defaults. */
export function resolveMeetingTemplate(input:MeetingTemplateResolutionInput,typeId:string):MeetingTemplateResolution|null {
 const type=input.types.find(value=>value.id===typeId&&!value.templateOnly)
 if(!type)return null
 const byId=new Map(input.types.map(value=>[value.id,value]))
 const candidates:{id:string|undefined|null;source:MeetingTemplateResolution['source']}[]=[
  {id:input.meetingTemplateId,source:'meeting'},
  {id:input.seriesTemplateId,source:'series'},
  {id:input.teamOverrides?.templateByType[typeId],source:'team'},
  {id:input.organizationDefaults?.templateByType[typeId],source:'organization'},
  {id:type.templateId||type.id,source:'legacy'}
 ]
 for(const candidate of candidates){
  if(!candidate.id)continue
  const template=byId.get(candidate.id)
  if(template)return {type,template,source:candidate.source}
 }
 return null
}

export function copyMeetingTemplate(source:MeetingType|undefined,existing:MeetingType[],id:string):MeetingType {
 const base=source?`${source.name.slice(0,65)} copy`:'New template'
 let name=base,n=2
 while(existing.some(type=>type.name.toLowerCase()===name.toLowerCase()))name=`${base} ${n++}`
 return {id,name:name.slice(0,80),scope:source?.scope||'team',templateId:id,templateOnly:true,shared:true,sections:source?source.sections.map(section=>({...section,spentMs:0})):[{id:'discussion',label:'Discussion',kind:'notes',minutes:25,spentMs:0,prompt:''},{id:'conclusion',label:'Conclusion',kind:'conclude',minutes:5,spentMs:0,prompt:''}]}
}
