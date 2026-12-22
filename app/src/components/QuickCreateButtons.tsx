import {useState} from 'react'
import {useApp} from '../state'
import {Modal, RowMenu} from '../lib/ui'
import type {PersonRef} from '../api'
import {IssueModal} from '../routes/Issues'
import {TodoModal} from '../routes/Todos'
import {HeadlineForm} from '../routes/Headlines'
const itemLabels = {headline: 'Headline', todo: 'Action Item', issue: 'Issue'}
type Kind = keyof typeof itemLabels
const itemTypes: Kind[] = ['headline', 'todo', 'issue']
const meetingItemTypes: Kind[] = ['todo', 'issue', 'headline']
type MeetingScope = {meetingId: string; occurrenceDate: string}

export default function QuickCreateButtons({companyId, onSaved, meetingMenu = false, meetingScope, meetingTeam}: {
  companyId: string
  onSaved?: () => void
  meetingMenu?: boolean
  meetingScope?: MeetingScope
  meetingTeam?: PersonRef[]
}) {
  const {me, companies, teams, team} = useApp()
  const [kind, setKind] = useState<Kind | null>(null)
  const [target, setTarget] = useState(companyId)
  const people = meetingTeam ?? [...new Map(Object.values(teams || {current: team}).flat().map(person => [person.id, person])).values()]
  const open = (value: Kind) => { setTarget(companyId); setKind(value) }
  const close = () => setKind(null)
  const done = () => { close(); onSaved?.() }
  const teamSelect = !meetingMenu && <label className="field">Team
    <select className="select" aria-label="Create in team" value={target} onChange={event => setTarget(event.target.value)}>
      {companies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}
    </select>
  </label>

  return <>
    {meetingMenu ? <RowMenu label="New" buttonText="New" buttonClassName="btn btn--primary">
      {closeMenu => meetingItemTypes.map(value => <button key={value} type="button" onClick={() => {closeMenu(); open(value)}}>{itemLabels[value]}</button>)}
    </RowMenu> : <div className="quick-create-buttons" aria-label="Create an item">
      {itemTypes.map(value => <button key={value} className="btn btn--primary" onClick={() => open(value)}>+ {itemLabels[value]}</button>)}
    </div>}
    {kind === 'headline' && <Modal title="New headline" onClose={close}>
      {teamSelect}<HeadlineForm key={target} companyId={target} meetingScope={meetingScope} onDone={done} onCancel={close}/>
    </Modal>}
    {kind === 'todo' && <TodoModal key={target} initial={null} companyId={target} meetingScope={meetingScope} team={people} defaultOwnerId={me.id} defaultOwnerName={me.name} onSaved={done} onClose={close} teamSelect={teamSelect}/>}
    {kind === 'issue' && <IssueModal key={target} initial={null} companyId={target} meetingScope={meetingScope} team={people} term="short" defaultOwnerId={me.id} onSaved={done} onClose={close} teamSelect={teamSelect}/>}
  </>
}
