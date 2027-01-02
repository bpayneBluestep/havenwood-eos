import {useEffect, useId, useState} from 'react'
import {getMemberWorkGuide} from '../api'
import {Avatar, ErrorBanner, Loading, PersonName} from '../lib/ui'
import {workGuideFields} from '../../../platform/workGuide'
import type {MeetingWorkGuide, WorkGuide} from '../../../platform/workGuide'
import './WorkGuide.css'

type GuideField = (typeof workGuideFields)[number]['key']

const links: Partial<Record<GuideField, string>> = {
  bigFive:'https://www.truity.com/test/big-five-personality-test',
  attachmentStyle:'https://www.attachmentproject.com/attachment-style-quiz/',
}

const guidance: Partial<Record<GuideField, string>> = {
  purpose:'Reflect on the values and purpose that motivate you and the experiences that make you feel fulfilled. Describe why those things matter to you and how they show up in your work, using specific examples. Share what helps you feel connected to that purpose.',
  workingGenius:'Identify the types of work that naturally energize you and those that drain or frustrate you, drawing on your Working Genius results if available. Give examples of each and explain how others can involve you in your strengths or support you in areas of frustration.',
  blindSpots:'Consider patterns in feedback, missed expectations, or situations where you struggle. Name your blind spots or the tasks where you need help, giving concrete examples. Explain how others can recognize those situations and what support would be most useful.',
  contribution:'Think about the work where your strengths meet the organization’s needs and where you have the greatest impact. Describe the responsibilities and conditions that let you contribute at your best, using examples of outcomes you helped achieve. Note where a different role or support would improve your contribution.',
  debate:'Describe how you participate in disagreements, including how you listen, challenge ideas, and invite other views. Explain how you prefer to receive candid feedback or difficult truths and what helps you respond constructively. Give an example and tell teammates how to approach you in those moments.',
}

function FieldHelp({label, text}: {label:string; text:string}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  return <span className="work-guide__help" onMouseLeave={()=>setDismissed(false)}>
    <button type="button" className="work-guide__info" aria-label={`Help for ${label}`}
      aria-describedby={id} aria-expanded={open} onBlur={()=>{setOpen(false);setDismissed(false)}}
      onClick={()=>{setOpen(!open);setDismissed(open)}}
      onKeyDown={event=>{if(event.key==='Escape'){setOpen(false);setDismissed(true);event.stopPropagation()}}}>i</button>
    <span id={id} role="tooltip" className="work-guide__tooltip" data-open={open} data-dismissed={dismissed}>{text}</span>
  </span>
}

export function WorkGuideFields({guide, onChange, disabled}: {
  guide:WorkGuide; onChange:(guide:WorkGuide)=>void; disabled:boolean
}) {
  const id = useId()
  return <section className="work-guide__editor" aria-labelledby={id}>
    <h2 id={id}>How to work with me</h2>
    <p className="muted">People in your organization, your manager, and your one-on-one participants can read these answers. Each field is optional.</p>
    {workGuideFields.map(({key,label,limit})=>{
      const field = `${id}-${key}`
      const help = guidance[key]
      const common = {id:field, value:guide[key]||'', maxLength:limit, disabled}
      return <div className="field" key={key}>
        <div className="work-guide__field-title">
          <label htmlFor={field}>{label}</label>
          {help&&<FieldHelp label={label} text={help}/>}
          {links[key]&&<a href={links[key]} target="_blank" rel="noreferrer" aria-label={`Open assessment for ${label}`}>Open assessment</a>}
        </div>
        {help
          ?<textarea {...common} className="textarea" rows={3} onChange={event=>onChange({...guide,[key]:event.target.value})}/>
          :<input {...common} className="input" onChange={event=>onChange({...guide,[key]:event.target.value})}/>}
      </div>
    })}
  </section>
}

function GuideAnswers({guide, help=false}: {guide:WorkGuide; help?:boolean}) {
  const answered=workGuideFields.filter(({key})=>guide[key]?.trim())
  if (!answered.length) return <p className="muted">No answers yet.</p>
  return <dl className="work-guide__answers">
    {answered.map(({key,label})=>{
      const hint=guidance[key]
      return <div key={key}>
        <dt>{links[key]?<a href={links[key]} target="_blank" rel="noreferrer">{label}</a>:label}
          {help&&hint&&<FieldHelp label={label} text={hint}/>}
        </dt>
        <dd>{guide[key]}</dd>
      </div>
    })}
  </dl>
}

export function DirectoryWorkGuide({personId}: {personId:string}) {
  const [guide,setGuide]=useState<WorkGuide|null>(null)
  const [error,setError]=useState('')
  const heading=useId()
  useEffect(()=>{
    let active=true
    getMemberWorkGuide(personId)
      .then(result=>{if(active)setGuide(result.guide)})
      .catch(err=>{if(active)setError(err.message||'Could not load this guide.')})
    return ()=>{active=false}
  },[personId])
  return <section className="work-guide__profile" aria-labelledby={heading}>
    <h3 id={heading}>How to work with me</h3>
    <ErrorBanner error={error}/>
    {guide?<GuideAnswers guide={guide} help/>:!error&&<Loading what="Loading guide"/>}
  </section>
}

export function MeetingWorkGuides({guides}: {guides:MeetingWorkGuide[]}) {
  const heading=useId()
  const ordered=guides.slice().sort((a,b)=>Number(b.role==='direct-report')-Number(a.role==='direct-report'))
  return <section className="work-guide" aria-labelledby={heading}>
    <h3 id={heading}>How to work with me</h3>
    <div className="work-guide__columns">
      {ordered.map(person=><ParticipantGuide key={person.personId} person={person}/>)}
    </div>
  </section>
}

function ParticipantGuide({person}: {person:MeetingWorkGuide}) {
  const panel=useId()
  const [expanded,setExpanded]=useState(false)
  const hasAnswers=workGuideFields.some(({key})=>person.guide[key]?.trim())
  return <article className="work-guide__participant">
    <header>
      <Avatar id={person.personId} name={person.name} sm/>
      <h4><PersonName id={person.personId} name={person.name}/></h4>
      {person.role&&<span className="pill pill--muted">{person.role==='manager'?'Manager':'Direct report'}</span>}
      {hasAnswers&&<button type="button" className="btn btn--sm work-guide__expand" aria-controls={panel} aria-expanded={expanded}
        aria-label={`${expanded?'Collapse':'Expand'} guide for ${person.name}`}
        onClick={()=>setExpanded(value=>!value)}>{expanded?'Collapse':'Expand guide'}</button>}
    </header>
    <div id={panel} className={expanded?'work-guide__panel':'work-guide__panel work-guide__panel--compact'}>
      <GuideAnswers guide={person.guide} help={expanded}/>
    </div>
  </article>
}
