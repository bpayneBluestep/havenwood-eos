import {createContext, useContext, useEffect, useState} from 'react'
import {issueDiscussionColor, issueDiscussionMs} from '../../../platform/liveSessionModel'
import type {LiveSessionView} from '../../../platform/liveSessionModel'
import {clockText} from './model'

interface IssueTimerState {
  session: LiveSessionView
  sectionIndex: number
  serverOffset: number
  busy: boolean
  restart: () => void
  onSolved: () => void
}

export const IssueTimerContext = createContext<IssueTimerState | null>(null)

export default function IssueDiscussionTimer() {
  const timer = useContext(IssueTimerContext)
  const [clock, setClock] = useState(Date.now)
  const active = !!timer && timer.session.activeIndex === timer.sectionIndex
  const running = active && timer.session.status === 'running'

  useEffect(() => {
    if (!running) return
    setClock(Date.now())
    const interval = window.setInterval(() => setClock(Date.now()), 250)
    return () => window.clearInterval(interval)
  }, [running])

  if (!timer) return null
  const elapsed = issueDiscussionMs(timer.session, timer.sectionIndex, clock + timer.serverOffset)
  const color = issueDiscussionColor(elapsed)
  return <div className="issue-discussion-timer">
    <div className={`issue-discussion-timer__time issue-discussion-timer__time--${color}${running ? ' is-running' : ''}`}
      role="timer" aria-label="Issue discussion timer">
      {clockText(elapsed)}
    </div>
    {!running && <span className="issue-discussion-timer__paused">Paused</span>}
    {timer.session.joined && <button type="button" className="btn btn--sm"
      disabled={!active || timer.busy} onClick={timer.restart}>Restart timer</button>}
  </div>
}
