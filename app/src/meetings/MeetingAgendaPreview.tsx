import {useId, useState} from 'react'
import type {ReactNode} from 'react'
import type {LiveSection} from '../../../platform/liveSessionModel'
import MeetingRating from './MeetingRating'

export default function MeetingAgendaPreview({sections, renderSection}: {
  sections:LiveSection[];
  renderSection:(section:{kind:string;label:string})=>ReactNode;
}) {
  const [selected,setSelected]=useState(0)
  const heading=useId()
  const section=sections[selected] ?? sections[0]
  if (!section) return null
  const content=renderSection({kind:section.kind||section.id,label:section.label})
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
      {section.kind==='conclude'&&<MeetingRating format="one-on-one" savedRating={null} savedRatingMax={8} busy={false}/>}
    </div>
  </section>
}
