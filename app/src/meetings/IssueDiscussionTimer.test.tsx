// @vitest-environment jsdom
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, expect, it, vi} from 'vitest'
import {changeLiveSection, defaultLiveSections} from '../../../platform/liveSessionModel'
import type {LiveSessionView} from '../../../platform/liveSessionModel'
import IssueDiscussionTimer, {IssueTimerContext} from './IssueDiscussionTimer'

afterEach(() => { cleanup(); vi.useRealTimers() })

it('shows the color changes, lets a joined attendee restart, and freezes the timer while away', () => {
  const start = new Date('2026-12-23T17:00:00Z').getTime()
  vi.useFakeTimers({now: start})
  const session: LiveSessionView = {
    id:'s', title:'Tactical', companyId:'team', meetingId:'', date:'2026-12-23',
    hostId:'host', hostName:'Host', status:'running', activeIndex:4, activeStartedAt:start,
    startedAt:start, endedAt:null, sections:defaultLiveSections(), rev:1,
    joined:true, canControl:false, serverNow:start, participants:[],
  }
  const restart = vi.fn()
  const state = {session, sectionIndex:4, serverOffset:0, busy:false, restart, onSolved:vi.fn()}
  const {rerender} = render(<IssueTimerContext.Provider value={state}><IssueDiscussionTimer/></IssueTimerContext.Provider>)
  const timer = screen.getByRole('timer', {name:'Issue discussion timer'})
  expect(timer.textContent).toBe('0:00')
  expect(timer.className).toContain('--green')
  act(() => vi.advanceTimersByTime(180000))
  expect(timer.textContent).toBe('3:00')
  expect(timer.className).toContain('--yellow')
  act(() => vi.advanceTimersByTime(121000))
  expect(timer.textContent).toBe('5:01')
  expect(timer.className).toContain('--red')
  expect(timer.className).toContain('is-running')
  fireEvent.click(screen.getByRole('button',{name:'Restart timer'}))
  expect(restart).toHaveBeenCalledOnce()
  const away = {...session, ...changeLiveSection(session, 'host', 'select', Date.now(), 5)}
  rerender(<IssueTimerContext.Provider value={{...state,session:away}}><IssueDiscussionTimer/></IssueTimerContext.Provider>)
  act(() => vi.advanceTimersByTime(30000))
  expect(timer.textContent).toBe('5:01')
  expect(timer.className).not.toContain('is-running')
  expect((screen.getByRole('button',{name:'Restart timer'}) as HTMLButtonElement).disabled).toBe(true)
})
