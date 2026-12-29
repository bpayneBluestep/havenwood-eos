import {useId, useState} from 'react'
import {
 TACTICAL_RATING_CATEGORIES, readTacticalRatingChoices, tacticalRatingTotal,
} from '../../../platform/liveSessionModel'
import type {
 TacticalRatingCategory, TacticalRatingChoices, TacticalRatingPoints, TacticalRatingSummary,
} from '../../../platform/liveSessionModel'

const categories: Record<TacticalRatingCategory, {label: string; prompt: string}> = {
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

const options: {label: string; points: TacticalRatingPoints}[] = [
 {label: '0–49%', points: 0},
 {label: '50–90%', points: 1},
 {label: '90%+', points: 2},
]

const l10Video = 'https://www.youtube.com/watch?v=1_iAxgB5k-k&pp=ygUWTDEwIG1lZXRpbmcgZ3VpZGVsaW5lcw%3D%3D'
const scoreFormat = new Intl.NumberFormat(undefined, {maximumFractionDigits: 2})

export function TacticalTeamScore({summary}: {summary: TacticalRatingSummary}) {
 const heading = useId()
 const {count, categoryAverages, composite} = summary

 return <section className="tactical-team-score" aria-labelledby={heading}>
  <div className="tactical-team-score__head">
   <h3 id={heading}>Composite team score</h3>
   <p className="muted">{count} {count === 1 ? 'complete rating' : 'complete ratings'}</p>
  </div>
  <dl>
   <div className="tactical-team-score__total">
    <dt>Overall average</dt>
    <dd>{scoreFormat.format(composite)}/10</dd>
   </div>
   {TACTICAL_RATING_CATEGORIES.map(category => <div key={category}>
    <dt>{categories[category].label}</dt>
    <dd>{scoreFormat.format(categoryAverages[category])}/2</dd>
   </div>)}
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
 savedChoices?: TacticalRatingChoices
 savedRating: number | null
 busy: boolean
 onSave: (choices: TacticalRatingChoices) => Promise<boolean>
}

export default function TacticalMeetingRating({savedChoices, savedRating, busy, onSave}: Props) {
 const id = useId()
 const [draft, setDraft] = useState<Partial<TacticalRatingChoices> | null>(null)
 const choices = draft ?? savedChoices ?? {}
 const complete = readTacticalRatingChoices(choices)
 const answered = TACTICAL_RATING_CATEGORIES.filter(category => choices[category] !== undefined).length

 return <section className="live-meeting__ratings live-meeting__ratings--tactical" aria-labelledby={id}>
  <h3 id={id}>Rate this Tactical meeting</h3>
  <form className="meeting-rating" onSubmit={async event => {
   event.preventDefault()
   if (complete && await onSave(complete)) setDraft(null)
  }}>
   {TACTICAL_RATING_CATEGORIES.map(category => {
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
      <p id={promptId}>{prompt}</p>
      {category === 'l10Format' && <L10Guidelines/>}
     </div>
     <fieldset className="meeting-rating__selection" disabled={busy} aria-labelledby={categoryId} aria-describedby={`${promptId} ${hintId}`}>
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
   <div className="meeting-rating__footer">
    <div role="status">
     <span>{complete ? `Your score ${tacticalRatingTotal(complete)}/10` : `${answered} of 5 categories answered`}</span>
     {savedRating !== null && <small className="muted">Saved rating {savedRating}/10</small>}
    </div>
    <button type="submit" className="btn btn--primary" disabled={!complete || busy || (!!savedChoices && !draft)}>
     {busy ? 'Saving…' : 'Save rating'}
    </button>
   </div>
  </form>
 </section>
}
