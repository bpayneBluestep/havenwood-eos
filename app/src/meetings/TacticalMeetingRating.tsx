import {useId, useState} from 'react'
import {
 TACTICAL_RATING_CATEGORIES, readTacticalRatingChoices, tacticalRatingTotal,
} from '../../../platform/liveSessionModel'
import type {
 TacticalRatingCategory, TacticalRatingChoices, TacticalRatingPoints,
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

 return <section className="live-meeting__ratings" aria-labelledby={id}>
  <h3 id={id}>Rate this Tactical meeting</h3>
  <p className="muted">Choose one answer in each category to submit your own rating.</p>
  <form className="meeting-rating" onSubmit={async event => {
   event.preventDefault()
   if (complete && await onSave(complete)) setDraft(null)
  }}>
   {TACTICAL_RATING_CATEGORIES.map(category => {
    const {label, prompt} = categories[category]
    const promptId = `${id}-${category}`
    return <fieldset className="meeting-rating__category" key={category} disabled={busy} aria-describedby={promptId}>
     <legend>{label}</legend>
     <p id={promptId}>{prompt}</p>
     <div className="meeting-rating__choices">
      {options.map(option => <label key={option.points}>
       <input type="radio" name={promptId} value={option.points} required checked={choices[category] === option.points}
        onChange={() => setDraft({...choices, [category]: option.points})}/>
       {option.label}
      </label>)}
     </div>
    </fieldset>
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
