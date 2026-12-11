import {useCallback,useEffect,useRef,useState} from 'react'
import {ErrorBanner,Loading} from '../lib/ui'
import {assignMeetingTemplate,copyMeetingTemplate,sectionKinds,validateMeetingTemplateAssignments,validateMeetingTypes} from '../../../platform/meetingTypes'
import type {MeetingTemplateAssignments,MeetingType} from '../../../platform/meetingTypes'
import type {LiveSection} from '../../../platform/liveSessionModel'
import {organizationMeetingTemplates,saveOrganizationMeetingTemplates} from '../api'
import {VoiceDictationInput, VoiceDictationTextarea} from '../components/VoiceDictation'

const kindLabels:Record<string,string>={segue:'Segue / check-in',headlines:'Headlines',todos:'Action Items',scorecard:'Scorecard',rocks:'Rocks',vision:'Vision & Plan',ids:'Issues',conclude:'Conclusion and ratings',notes:'Discussion prompt'}
type TemplateState={rev:number;templateRev:number;types:MeetingType[];defaults:MeetingTemplateAssignments}
function newTemplateId(){return `template_${crypto.randomUUID()}`}
function currentTemplateId(state:TemplateState,typeId:string){const type=state.types.find(value=>value.id===typeId&&!value.templateOnly);return state.defaults.templateByType[typeId]||type?.templateId||type?.id||''}

export default function MeetingTypesAdmin() {
 const [catalog,setCatalog]=useState<TemplateState|null>(null)
 const latest=useRef<TemplateState|null>(null)
 const [selectedTypeId,setSelectedTypeId]=useState('l10')
 const [selectedTemplateId,setSelectedTemplateId]=useState('')
 const [bulkTemplateId,setBulkTemplateId]=useState('')
 const [bulkTypeIds,setBulkTypeIds]=useState<string[]>([])
 const [busy,setBusy]=useState(false)
 const busyRef=useRef(false)
 const [dirty,setDirty]=useState(false)
 const dirtyRef=useRef(false)
 const failedVersion=useRef<number|null>(null)
 const [error,setError]=useState<string|null>(null)
 const version=useRef(0)

 useEffect(()=>{
  let active=true
  organizationMeetingTemplates().then(value=>{
   if(!active)return
   const state:TemplateState={rev:value.rev,templateRev:value.templateRev,types:value.types,defaults:value.defaults}
   latest.current=state;setCatalog(state)
   const first=value.types.find(type=>type.id==='l10'&&!type.templateOnly)||value.types.find(type=>!type.templateOnly)
   if(first){setSelectedTypeId(first.id);setSelectedTemplateId(value.defaults.templateByType[first.id]||first.templateId||first.id)}
   setBulkTemplateId(value.types.find(type=>type.templateOnly)?.id||value.types[0]?.id||'')
  }).catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Meeting templates could not be loaded.')})
  return()=>{active=false}
 },[])

 const update=useCallback((change:(current:TemplateState)=>TemplateState)=>{
  const current=latest.current
  if(!current)return
  const next=change(current)
  latest.current=next;setCatalog(next);version.current+=1;dirtyRef.current=true;setDirty(true);setError(null)
  failedVersion.current=null
 },[])

 const flush=useCallback(async()=>{
  const snapshot=latest.current
  if(!snapshot||!dirtyRef.current||busyRef.current)return
  let types:MeetingType[]
  let defaults:MeetingTemplateAssignments
  try{
   types=validateMeetingTypes(snapshot.types)
   defaults=validateMeetingTemplateAssignments(snapshot.defaults,types)
  }catch(reason){setError(reason instanceof Error?reason.message:'Check the meeting template settings.');return}
  busyRef.current=true;setBusy(true);setError(null)
  const sentVersion=version.current
  try{
   const saved=await saveOrganizationMeetingTemplates({rev:snapshot.rev,templateRev:snapshot.templateRev,types,defaults})
   const savedState:TemplateState={rev:saved.rev,templateRev:saved.templateRev,types:saved.types,defaults:saved.defaults}
   const latestState=latest.current
   if(version.current===sentVersion||!latestState){latest.current=savedState;setCatalog(savedState);dirtyRef.current=false;setDirty(false)}
   else {const next={...latestState,rev:saved.rev,templateRev:saved.templateRev};latest.current=next;setCatalog(next);dirtyRef.current=true;setDirty(true)}
  }catch(reason){failedVersion.current=sentVersion;setError(reason instanceof Error?reason.message:'Meeting template settings were not saved.')}
  finally{busyRef.current=false;setBusy(false)}
 },[])

 const reloadCatalog=useCallback(async()=>{
  if(dirtyRef.current&&!confirm('Discard unsaved template changes and reload the saved settings?'))return
  setError(null)
  try{
   const value=await organizationMeetingTemplates()
   const state:TemplateState={rev:value.rev,templateRev:value.templateRev,types:value.types,defaults:value.defaults}
   latest.current=state;setCatalog(state);dirtyRef.current=false;setDirty(false);failedVersion.current=null;version.current+=1
   const first=value.types.find(type=>type.id==='l10'&&!type.templateOnly)||value.types.find(type=>!type.templateOnly)
   if(first){setSelectedTypeId(first.id);setSelectedTemplateId(value.defaults.templateByType[first.id]||first.templateId||first.id)}
   setBulkTemplateId(value.types.find(type=>type.templateOnly)?.id||value.types[0]?.id||'')
  }catch(reason){setError(reason instanceof Error?reason.message:'Meeting templates could not be loaded.')}
 },[])

 useEffect(()=>{
  if(!dirty||busy||failedVersion.current===version.current)return
  const timer=window.setTimeout(()=>void flush(),500)
  return()=>window.clearTimeout(timer)
 },[catalog,dirty,busy,flush])

 const meetingTypes=(catalog?.types||[]).filter(type=>!type.templateOnly)
 const templates=(catalog?.types||[])
 const selectedType=meetingTypes.find(type=>type.id===selectedTypeId)||meetingTypes[0]
 const assignedTemplateId=catalog&&selectedType?currentTemplateId(catalog,selectedType.id):''
 const template=templates.find(value=>value.id===selectedTemplateId)
 const defaultUseCount=catalog?Object.values(catalog.defaults.templateByType).filter(id=>id===selectedTemplateId).length:0

 function selectMeetingType(typeId:string){
  setSelectedTypeId(typeId)
  if(catalog)setSelectedTemplateId(currentTemplateId(catalog,typeId))
 }
 function updateTemplate(patch:Partial<MeetingType>){
  if(!template)return
  update(current=>({...current,types:current.types.map(value=>value.id===template.id?{...value,...patch}:value)}))
 }
 function updateSection(index:number,patch:Partial<LiveSection>){
  if(!template)return
  let sections=template.sections.map((value,i)=>i===index?{...value,...patch}:value)
  if(patch.kind==='conclude'){
   sections=sections.map((value,i)=>i!==index&&value.kind==='conclude'?{...value,kind:'notes'}:value)
   const conclusion=sections.splice(index,1)[0];sections.push(conclusion)
  }
  if(!sections.some(value=>value.kind==='conclude'))sections.push({id:`conclusion_${Date.now().toString(36)}`,label:'Conclusion',kind:'conclude',minutes:5,spentMs:0,prompt:''})
  updateTemplate({sections})
 }
 function moveSection(index:number,delta:number){
  if(!template)return
  const sections=[...template.sections]
  ;[sections[index],sections[index+delta]]=[sections[index+delta],sections[index]]
  updateTemplate({sections})
 }
 function addTemplate(copy:boolean){
  if(!catalog||catalog.types.length>=20)return
  const source=copy?template:undefined
  const created=copyMeetingTemplate(source,catalog.types,newTemplateId())
  update(current=>({...current,types:[...current.types,created]}))
  setSelectedTemplateId(created.id)
 }
 function removeTemplate(){
  if(!catalog||!template?.templateOnly)return
  const usedByDefault=Object.values(catalog.defaults.templateByType).includes(template.id)
  if(usedByDefault||!confirm(`Remove “${template.name}” from the organization library?`))return
  update(current=>({...current,types:current.types.filter(value=>value.id!==template.id)}))
  const next=templates.find(value=>value.id!==template.id)
  setSelectedTemplateId(next?.id||'')
 }
 function assignOne(typeId:string,templateId:string){
  if(!catalog)return
  update(current=>({...current,defaults:{...current.defaults,templateByType:{...current.defaults.templateByType,[typeId]:templateId}}}))
 }
 function toggleBulkType(typeId:string){setBulkTypeIds(current=>current.includes(typeId)?current.filter(value=>value!==typeId):[...current,typeId])}
 function applyBulk(){
  if(!catalog||!bulkTypeIds.length||!bulkTemplateId)return
  try{update(current=>({...current,defaults:assignMeetingTemplate(current.defaults,bulkTypeIds,bulkTemplateId,current.types)}));setBulkTypeIds([])}
  catch(reason){setError(reason instanceof Error?reason.message:'Choose meeting types and a template.')}
 }

 if(!catalog)return error?<div className="meeting-template-admin"><ErrorBanner error={error}/><button className="btn" onClick={()=>{setError(null);organizationMeetingTemplates().then(value=>{const state:TemplateState={rev:value.rev,templateRev:value.templateRev,types:value.types,defaults:value.defaults};latest.current=state;setCatalog(state);const first=value.types.find(type=>type.id==='l10'&&!type.templateOnly)||value.types.find(type=>!type.templateOnly);if(first){setSelectedTypeId(first.id);setSelectedTemplateId(value.defaults.templateByType[first.id]||first.templateId||first.id)}setBulkTemplateId(value.types.find(type=>type.templateOnly)?.id||value.types[0]?.id||'')}).catch(reason=>setError(reason instanceof Error?reason.message:'Meeting templates could not be loaded.'))}}>Retry</button></div>:<Loading what="organization meeting templates"/>

 return <section className="meeting-template-admin" aria-label="Organization meeting templates" onBlurCapture={()=>{if(dirtyRef.current&&failedVersion.current!==version.current)void flush()}}>
  {error&&<ErrorBanner error={error} onDismiss={()=>setError(null)}/>}
  <div className="card meeting-template-admin__panel">
   <div className="meeting-template-admin__heading"><div><span className="eyebrow">Template library</span><h2>Edit templates</h2><p className="muted">Choose a meeting type to find its current template. Edit template content here. Assignments are managed below.</p></div><div className="meeting-template-admin__status"><div className="meeting-template-admin__save" role="status" aria-live="polite">{busy?'Saving…':error?'Not saved':dirty?'Waiting to save…':'All changes saved'}</div>{error&&dirty&&<><button className="btn btn--sm" disabled={busy} onClick={()=>{failedVersion.current=null;void flush()}}>Retry save</button><button className="btn btn--sm" disabled={busy} onClick={()=>void reloadCatalog()}>Discard and reload</button></>}</div></div>
   <div className="meeting-template-admin__controls">
    <label>Meeting type<select className="select" aria-label="Meeting type to edit" value={selectedType?.id||''} disabled={busy} onChange={event=>selectMeetingType(event.target.value)}>{meetingTypes.map(value=><option key={value.id} value={value.id}>{value.name}</option>)}</select></label>
    <label>Template to edit<select className="select" aria-label="Template to edit" value={selectedTemplateId} disabled={busy} onChange={event=>setSelectedTemplateId(event.target.value)}>{templates.map(value=><option key={value.id} value={value.id}>{value.name}{value.templateOnly?' · Library':''}</option>)}</select></label>
    <div className="meeting-template-admin__buttons"><button className="btn btn--primary" disabled={busy||templates.length>=20} onClick={()=>addTemplate(false)}>+ New template</button><button className="btn" disabled={busy||templates.length>=20||!template} onClick={()=>addTemplate(true)}>Copy selected</button></div>
   </div>
   {selectedType&&<p className="meeting-template-admin__context">{template?.id===assignedTemplateId?<>This is the template currently assigned to <strong>{selectedType.name}</strong>.</>:<>The template assigned to <strong>{selectedType.name}</strong> is <strong>{templates.find(value=>value.id===assignedTemplateId)?.name||'unavailable'}</strong>.</>} Editing a template does not change its assignments.</p>}
   {template?<fieldset className="agenda-editor meeting-template-admin__editor" disabled={busy}>
    <legend>{template.name}</legend>
    {template.templateOnly&&<label className="meeting-template-admin__name">Template name<VoiceDictationInput className="input" aria-label="Template name" value={template.name} maxLength={80} onChange={event=>updateTemplate({name:event.target.value})}/></label>}
    <p className="muted">{defaultUseCount?`Organization default for ${defaultUseCount} meeting type${defaultUseCount===1?'':'s'}.`: 'Not assigned as an organization default.'} Running meetings keep their saved agenda.</p>
    <ol className="agenda-editor__sections">{template.sections.map((value,index)=><li key={value.id}><div className="agenda-editor__row"><label>Section name<VoiceDictationInput className="input" aria-label={`Section ${index+1} name`} value={value.label} onChange={event=>updateSection(index,{label:event.target.value})}/></label><label>Minutes<input className="input" aria-label={`Section ${index+1} minutes`} type="number" min={1} max={240} value={value.minutes} onChange={event=>updateSection(index,{minutes:Number(event.target.value)})}/></label><label>Content<select className="select" aria-label={`Section ${index+1} content`} value={value.kind} onChange={event=>updateSection(index,{kind:event.target.value})}>{sectionKinds.map(kind=><option key={kind} value={kind}>{kindLabels[kind]}</option>)}</select></label><div className="live-meeting__controls"><button type="button" className="btn btn--sm" aria-label={`Move section ${index+1} up`} disabled={index===0||value.kind==='conclude'} onClick={()=>moveSection(index,-1)}>↑</button><button type="button" className="btn btn--sm" aria-label={`Move section ${index+1} down`} disabled={index===template.sections.length-1||template.sections[index+1]?.kind==='conclude'} onClick={()=>moveSection(index,1)}>↓</button><button type="button" className="btn btn--sm" aria-label={`Remove section ${index+1}`} disabled={value.kind==='conclude'} onClick={()=>updateTemplate({sections:template.sections.filter((_,i)=>i!==index)})}>Remove</button></div></div><label>Prompt<VoiceDictationTextarea className="input" aria-label={`Section ${index+1} prompt`} rows={2} maxLength={2000} value={value.prompt||''} onChange={event=>updateSection(index,{prompt:event.target.value})}/></label></li>)}</ol>
    <div className="meeting-template-admin__editor-actions"><button type="button" className="btn" disabled={template.sections.length>=20} onClick={()=>{const sections=[...template.sections];sections.splice(Math.max(0,sections.length-1),0,{id:`section_${Date.now().toString(36)}`,label:'Discussion',kind:'notes',minutes:5,spentMs:0,prompt:''});updateTemplate({sections})}}>+ Section</button>{template.templateOnly&&<button type="button" className="btn btn--danger" disabled={busy||defaultUseCount>0} onClick={removeTemplate}>Remove template</button>}</div>
   </fieldset>:<div className="empty meeting-template-admin__empty">No template is available to edit.</div>}
  </div>

  <div className="card meeting-template-admin__panel meeting-template-admin__assignments">
   <div className="meeting-template-admin__heading"><div><span className="eyebrow">Meeting defaults</span><h2>Assign templates</h2><p className="muted">Choose which agenda loads for each meeting type. Team overrides stay separate.</p></div></div>
   <div className="meeting-template-admin__bulk">
    <label>Assign one template<select className="select" aria-label="Template for bulk assignment" value={bulkTemplateId} disabled={busy||templates.length===0} onChange={event=>setBulkTemplateId(event.target.value)}>{templates.map(value=><option key={value.id} value={value.id}>{value.name}</option>)}</select></label>
    <span className="meeting-template-admin__bulk-hint">Select one or more types below, then apply.</span>
    <button className="btn btn--primary" disabled={busy||bulkTypeIds.length===0||!bulkTemplateId} onClick={applyBulk}>Assign to selected ({bulkTypeIds.length})</button>
   </div>
   <div className="meeting-template-admin__table" role="table" aria-label="Template assignments">
    <div className="meeting-template-admin__table-head" role="row"><span role="columnheader">Bulk</span><span role="columnheader">Meeting type</span><span role="columnheader">Assigned template</span></div>
    {meetingTypes.map(type=><div className="meeting-template-admin__table-row" role="row" key={type.id}>
     <label className="meeting-template-admin__bulk-check"><input type="checkbox" aria-label={`Select ${type.name} for bulk assignment`} checked={bulkTypeIds.includes(type.id)} disabled={busy} onChange={()=>toggleBulkType(type.id)}/></label>
     <div className="meeting-template-admin__type-name"><strong>{type.name}</strong><span className="muted">{type.scope==='private'?'Private meeting':'Team meeting'}</span></div>
     <label className="meeting-template-admin__mapping"><span className="sr-only">Template for {type.name}</span><select className="select" aria-label={`Template for ${type.name}`} value={currentTemplateId(catalog,type.id)} disabled={busy} onChange={event=>assignOne(type.id,event.target.value)}>{templates.map(value=><option key={value.id} value={value.id}>{value.name}</option>)}</select></label>
    </div>)}
   </div>
   <p className="meeting-template-admin__footnote">All one-on-one meetings use the organization template. For other meeting types, a team-specific override can replace the default. Running meetings keep their saved agenda.</p>
  </div>
 </section>
}
