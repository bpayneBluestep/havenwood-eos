import {useId, useState} from 'react'
import type {ReactNode} from 'react'
import {meetingRatingMax} from '../../../platform/liveSessionModel'
import type {LiveSection, MeetingRatingFormat} from '../../../platform/liveSessionModel'
import MeetingRating from './MeetingRating'
import './live.css'

export default function MeetingAgendaPreview({sections, renderSection, ratingFormat}: {
  sections:LiveSection[];
  renderSection:(section:{kind:string;label:string;number:number})=>ReactNode;
  ratingFormat?: MeetingRatingFormat;
}) {
  const [selected,setSelected]=useState(0)
  const heading=useId()
  const section=sections[selected] ?? sections[0]
  if (!section) return null
  const kind=section.kind||section.id
  const content=renderSection({kind,label:section.label,number:sections.indexOf(section)+1})
  return <section className="card card__body meeting-agenda-preview" aria-labelledby={heading}>
    <h2 id={heading}>Meeting agenda</h2>
    <nav className="meeting-agenda-preview__steps" aria-label="Preview meeting sections">
      {sections.map((item,index)=><button type="button" className="btn btn--sm" key={item.id}
        aria-current={section.id===item.id?'step':undefined} onClick={()=>setSelected(index)}>{item.label}</button>)}
    </nav>
    <div key={section.id}>
      <h3>{section.label}</h3>
      {section.prompt&&<p className="muted">{section.prompt}</p>}
      {content}
      {kind==='conclude'&&ratingFormat&&<MeetingRating format={ratingFormat} savedRating={null}
        savedRatingMax={meetingRatingMax(ratingFormat)} busy={false}/>}
    </div>
  </section>
}
