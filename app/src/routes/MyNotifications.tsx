import {useEffect,useState} from 'react'
import {getMyNotificationPreferences,saveMyNotificationPreferences} from '../api'
import type {DueReminder,NotificationChannels,NotificationPreferences} from '../api'
import {useApp} from '../state'
import {normalizeUsPhone} from '../../../platform/notifications'
import {VoiceDictationInput} from '../components/VoiceDictation'

type Draft={phone:string;assignment:NotificationChannels;reminders:DueReminder[]}
const defaults=():Draft=>({phone:'',assignment:{email:true,text:false},reminders:[{id:'three-days',when:'before',days:3,email:true,text:false}]})
function draftOf(value:NotificationPreferences):Draft{return {phone:value.phone||'',assignment:{...value.assignment},reminders:value.reminders.map(reminder=>({...reminder}))}}
function id():string{return typeof crypto!=='undefined'&&'randomUUID'in crypto?crypto.randomUUID():`reminder-${Date.now()}-${Math.random().toString(36).slice(2)}`}

export default function MyNotifications({embedded=false}:{embedded?:boolean}) {
 const {me}=useApp()
 return <NotificationSettings key={me.id} embedded={embedded}/>
}

function NotificationSettings({embedded}:{embedded:boolean}) {
 const [draft,setDraft]=useState<Draft>(defaults)
 const [saved,setSaved]=useState<Draft>(defaults)
 const [rev,setRev]=useState(0)
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [status,setStatus]=useState('Loading your saved settings…')
 useEffect(()=>{let live=true;getMyNotificationPreferences().then(value=>{if(!live)return;const next=draftOf(value);setDraft(next);setSaved(next);setRev(value.rev);setStatus('Settings loaded.')}).catch(error=>{if(live)setStatus(error.message||'Could not load your saved settings.')}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[])
 const update=(next:Draft)=>{setDraft(next);setStatus('You have unsaved changes.')}
 const save=async()=>{setSaving(true);setStatus('Saving…');try{const value=await saveMyNotificationPreferences(draft,rev);const next=draftOf(value);setDraft(next);setSaved(next);setRev(value.rev);setStatus('Your notification settings are saved.')}catch(error:any){setStatus(error.message||'Could not save your settings. Reload the page and try again.')}finally{setSaving(false)}}
 const canText=!!normalizeUsPhone(draft.phone)
 const channels=(value:NotificationChannels,change:(next:NotificationChannels)=>void,label:string)=><div className="notification-channels"><label><input type="checkbox" checked={value.email} disabled={loading||saving} aria-label={`${label}: Email`} onChange={event=>change({...value,email:event.target.checked})}/>Email</label><label title={canText?'Receive this alert by text.':'Add a valid US phone number to enable text alerts.'}><input type="checkbox" checked={value.text} disabled={loading||saving||(!canText&&!value.text)} aria-label={`${label}: Text`} onChange={event=>change({...value,text:event.target.checked})}/>Text{!canText&&!value.text&&<span className="muted"> (add phone number)</span>}</label></div>
 const changed=JSON.stringify(draft)!==JSON.stringify(saved)
 return <section className={embedded?'notification-settings':'page notification-settings'} aria-label="My Notifications">
  <div className="page__head"><div><h1>My Notifications</h1><p className="page__sub">Choose which Action Item alerts you receive.</p></div><span className="pill pill--muted">Email active</span></div>
  <div className="card card__body notification-notice"><strong>Email alerts are active.</strong><p>Your settings save to your TenK account. Due date reminders run each day at 8:00 a.m. Mountain time. Text messages use the phone number you enter below. Only turn on text alerts if you agree to receive TenK notifications by SMS. Message and data rates may apply.</p><label className="notification-phone">Your US phone number<VoiceDictationInput className="input" type="tel" autoComplete="tel" value={draft.phone} disabled={loading||saving} placeholder="(555) 555-0100" aria-label="Your US phone number" onChange={event=>update({...draft,phone:event.target.value})}/></label>{draft.phone&&!canText&&<p className="notification-phone__error" role="alert">Enter a valid US phone number with 10 digits.</p>}</div>
  <div className="card card__body"><h2>When an Action Item is assigned to me</h2><p className="muted">Default: email with the Action Item details.</p>{channels(draft.assignment,assignment=>update({...draft,assignment}),'Assignment')}</div>
  <div className="card card__body"><h2>Due date reminders</h2><p className="muted">Choose reminder times before, on, or after the due date.</p>
   {draft.reminders.map((rule,index)=><div className="notification-rule" key={rule.id} role="group" aria-label={`Reminder ${index+1}`}>
    <label>When<select className="select" value={rule.when} disabled={loading||saving} onChange={event=>update({...draft,reminders:draft.reminders.map(r=>r.id===rule.id?{...r,when:event.target.value as DueReminder['when'],days:event.target.value==='on'?0:r.days}:r)})}><option value="before">Before due date</option><option value="on">On due date</option><option value="after">After due date</option></select></label>
    {rule.when!=='on'&&<label>Days<input className="input" type="number" min={0} max={365} value={rule.days} disabled={loading||saving} onChange={event=>{const days=Number(event.target.value);if(Number.isInteger(days)&&days>=0&&days<=365)update({...draft,reminders:draft.reminders.map(r=>r.id===rule.id?{...r,days}:r)})}}/></label>}
    {channels(rule,value=>update({...draft,reminders:draft.reminders.map(r=>r.id===rule.id?{...r,...value}:r)}),`Reminder ${index+1}`)}
    <button className="btn btn--sm" disabled={loading||saving} aria-label={`Remove reminder ${index+1}`} onClick={()=>update({...draft,reminders:draft.reminders.filter(r=>r.id!==rule.id)})}>Remove</button>
   </div>)}
   <button className="btn" disabled={loading||saving||draft.reminders.length>=20} onClick={()=>update({...draft,reminders:[...draft.reminders,{id:id(),when:'after',days:1,email:true,text:false}]})}>+ Add reminder</button>
  </div>
  <div className="notification-save"><button className="btn btn--primary" disabled={loading||saving||!changed||((draft.assignment.text||draft.reminders.some(rule=>rule.text))&&!canText)} onClick={save}>{saving?'Saving…':'Save notification settings'}</button><p className="muted" role="status">{status}</p></div>
 </section>
}
