import {useId, useState} from 'react'
import {
 meetingRatingCategories, meetingRatingMax, meetingRatingTotal, readMeetingRatingChoices,
} from '../../../platform/liveSessionModel'
import type {
 MeetingRatingCategory, MeetingRatingChoices, MeetingRatingFormat, MeetingRatingPoints, MeetingRatingSummary,
} from '../../../platform/liveSessionModel'

const categories: Record<MeetingRatingCategory, {label: string; prompt: string}> = {
 timeliness: {
  label: 'Timeliness',
  prompt: 'We started on time with all team members present.',
 },
 personalFocus: {
  label: 'Personal focus',
  prompt: 'I reviewed and completed each section before the meeting. I focused on the agenda item at hand and kept track of each person’s Scorecard metrics. I avoided tangents, silenced my devices, and stayed away from messages, tasks, and email unrelated to the meeting.',
 },
 l10Format: {
  label: 'L10 format',
  prompt: 'We followed the L10 guidelines and time limits for Headlines, Issues, Action Items, Rocks, and Scorecard. We focused on issues over tasks, decided who was responsible, made progress on our most important issues, and set aside time to work on the business.',
 },
 teamHealth: {
  label: 'Team health',
  prompt: 'I showed that I cared about others and challenged them directly. I tracked and completed my Action Items on time and took responsibility for my performance. I was willing to speak up and disagree openly to find the truth.',
 },
 feeling: {
  label: 'Feeling',
  prompt: 'I left feeling clear, uplifted, energized, and more prepared for my role.',
 },
}

const options: {label: string; points: MeetingRatingPoints}[] = [
 {label: '0–49%', points: 0},
 {label: '50–90%', points: 1},
 {label: '90%+', points: 2},
]

const l10Video = 'https://www.youtube.com/watch?v=1_iAxgB5k-k&pp=ygUWTDEwIG1lZXRpbmcgZ3VpZGVsaW5lcw%3D%3D'
const scoreFormat = new Intl.NumberFormat(undefined, {minimumFractionDigits: 1, maximumFractionDigits: 1})

export function CompositeMeetingScore({format, summary}: {format: MeetingRatingFormat; summary: MeetingRatingSummary}) {
 const heading = useId()
 const {count, categoryAverages, composite} = summary

 return <section className="meeting-rating-summary" aria-labelledby={heading}>
  <div className="meeting-rating-summary__head">
   <h3 id={heading}>{format === 'tactical' ? 'Composite team score' : 'Composite one-on-one score'}</h3>
   <p className="muted">{count} {count === 1 ? 'complete rating' : 'complete ratings'}</p>
   <p className="muted">Category scores are out of 2.</p>
  </div>
  <dl>
   <div className="meeting-rating-summary__total">
    <dt>Overall average (out of {meetingRatingMax(format)})</dt>
    <dd>{scoreFormat.format(composite)}</dd>
   </div>
   {meetingRatingCategories(format).map(category => {
    const average = categoryAverages[category]
    return average === undefined ? null : <div key={category}>
     <dt>{categories[category].label}</dt>
     <dd>{scoreFormat.format(average)}</dd>
    </div>
   })}
  </dl>
 </section>
}

function L10Guidelines() {
 return <details className="meeting-rating__guidelines">
  <summary>L10 guidelines</summary>
  <ol>
   <li><strong>Same day.</strong> Hold the meeting on the exact same day every week.</li>
   <li><strong>Same time.</strong> Keep the time slot fixed on everyone’s calendar.</li>
   <li><strong>Same agenda.</strong> Follow the exact structure every single week without deviation.</li>
   <li><strong>Start on time.</strong> Begin at the scheduled minute, even if someone is running late.</li>
   <li><strong>End on time.</strong> Stop strictly at the 90-minute mark, regardless of how many issues remain.</li>
  </ol>
  <h5>Roles &amp; Attendance Rules</h5>
  <ul>
   <li><strong>Mandatory attendance.</strong> Every leadership team member must attend unless they are on vacation or have a major emergency.</li>
   <li><strong>Optimal group size.</strong> Keep the room between 4 and 7 people. Larger groups slow down problem-solving.</li>
   <li><strong>Fixed roles.</strong> Designate one Facilitator (to watch the clock and keep the team moving) and one Scribe (to record To-Dos and Issues) so you never waste time deciding who leads.</li>
   <li><strong>No tangents.</strong> Stick strictly to facts and numbers. Drop off-track items onto the Issues List and move on. Discuss them when you reach Issues.</li>
   <li>Rate issues based on importance, and solve in order of importance.</li>
   <li><strong>Bottlenecks go in permanent headlines.</strong> Quickly review bottlenecks each week.</li>
  </ul>
 </details>
}

interface Props {
 format: MeetingRatingFormat
 savedChoices?: MeetingRatingChoices
 savedRating: number | null
 savedRatingMax: number
 busy: boolean
 onSave?: (choices: MeetingRatingChoices) => Promise<boolean>
}

export default function MeetingRating({format, savedChoices, savedRating, savedRatingMax, busy, onSave}: Props) {
 const id = useId()
 const [draft, setDraft] = useState<Partial<MeetingRatingChoices> | null>(null)
 const choices = draft ?? savedChoices ?? {}
 const complete = readMeetingRatingChoices(format, choices)
 const shownCategories = meetingRatingCategories(format)
 const answered = shownCategories.filter(category => choices[category] !== undefined).length

 return <section className="live-meeting__ratings live-meeting__ratings--compact" aria-labelledby={id}>
  <h3 id={id}>{format === 'tactical' ? 'Rate this Tactical meeting' : 'Rate this one-on-one'}</h3>
  <form className="meeting-rating" onSubmit={async event => {
   event.preventDefault()
   if (complete && onSave && await onSave(complete)) setDraft(null)
  }}>
   {shownCategories.map(category => {
    const {label, prompt} = categories[category]
    const categoryId = `${id}-${category}`
    const promptId = `${categoryId}-prompt`
    const hintId = `${categoryId}-hint`
    return <div className="meeting-rating__category" key={category}>
     <div className="meeting-rating__description">
      <div className="meeting-rating__title">
       <h4 id={categoryId}>{label}</h4>
       {category === 'l10Format' && <a href={l10Video} target="_blank" rel="noreferrer">Watch the L10 video</a>}
      </div>
      <p id={promptId}>{format === 'one-on-one' && category === 'timeliness'
       ? 'We started on time with everyone present.' : prompt}</p>
      {category === 'l10Format' && <L10Guidelines/>}
     </div>
     <fieldset className="meeting-rating__selection" disabled={busy||!onSave} aria-labelledby={categoryId} aria-describedby={`${promptId} ${hintId}`}>
      <p id={hintId}>Select the percent achievement in this category</p>
      <div className="meeting-rating__choices">
       {options.map(option => <label key={option.points}>
        <input type="radio" name={categoryId} value={option.points} required checked={choices[category] === option.points}
         onChange={() => setDraft({...choices, [category]: option.points})}/>
        {option.label}
       </label>)}
      </div>
     </fieldset>
    </div>
   })}
   {onSave&&<div className="meeting-rating__footer">
    <div role="status">
     <span>{complete ? `Your score ${meetingRatingTotal(complete)}/${meetingRatingMax(format)}` : `${answered} of ${shownCategories.length} categories answered`}</span>
     {savedRating !== null && <small className="muted">Saved rating {savedRating}/{savedRatingMax}</small>}
    </div>
    <button type="submit" className="btn btn--primary" disabled={!complete || busy || (!!savedChoices && !draft)}>
     {busy ? 'Saving…' : 'Save rating'}
    </button>
   </div>}
  </form>
 </section>
}
