// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Measurable, Scorecard as ScorecardData } from '../api'
import Scorecard from './Scorecard'

const api = vi.hoisted(() => ({
  getScorecard: vi.fn(),
  getMeetingScorecard: vi.fn(),
  saveMeasurable: vi.fn(),
  getMeetings: vi.fn().mockResolvedValue({ rows: [] }),
  peekScorecard: vi.fn(),
}))
vi.mock('../api', async () => ({ ...await vi.importActual('../api'), ...api }))
vi.mock('../state', () => {
  const company = { id: 'team', name: 'Example team', settings: { scorecardCadences: ['weekly'] } }
  const app = {
    company,
    companies: [company],
    team: [{ id: 'owner', name: 'Owner' }],
    me: { id: 'owner', name: 'Owner' },
    scorecardEditing: true,
  }
  return { useApp: () => app }
})

const measurable: Measurable = {
  id: 'm1', title: 'Quality Leads', cadence: 'weekly', ownerId: 'owner', ownerName: 'Owner',
  active: true, archivedAt: null, group: 'Weekly', valueType: 'number', rev: 1, displayOrder: 1,
  goal: { op: 'gte', target: 15, target2: null }, cells: [], escalate: false,
}
const list = (row: Measurable): ScorecardData => ({ rows: [row], periods: [], currentPeriod: '', cadence: 'weekly' })
afterEach(() => { cleanup(); vi.clearAllMocks() })

it('saves both tags, loads them in settings, and clears either tag independently', async () => {
  const user = userEvent.setup()
  let saved = measurable
  api.getScorecard.mockImplementation(async () => list(saved))
  api.saveMeasurable.mockImplementation(async ({ tags }) => {
    saved = { ...saved, tags, rev: saved.rev + 1 }
    return saved
  })
  render(<Scorecard />)
  await user.click(await screen.findByRole('button', { name: measurable.title }))
  let dialog = within(screen.getByRole('dialog', { name: 'Edit measurable' }))
  await user.click(dialog.getByRole('checkbox', { name: 'Company' }))
  await user.click(dialog.getByRole('checkbox', { name: 'Leading' }))
  await user.click(dialog.getByRole('button', { name: 'Save' }))
  const row = within(screen.getByRole('rowheader'))
  await row.findByText('Company')
  expect(row.getByText('Leading')).toBeTruthy()
  expect(api.saveMeasurable).toHaveBeenCalledWith(expect.objectContaining({ tags: ['company', 'leading'], rev: 1 }))

  await user.click(row.getByRole('button', { name: measurable.title }))
  dialog = within(screen.getByRole('dialog', { name: 'Edit measurable' }))
  const company = dialog.getByRole<HTMLInputElement>('checkbox', { name: 'Company' })
  const leading = dialog.getByRole<HTMLInputElement>('checkbox', { name: 'Leading' })
  expect(company.checked && leading.checked).toBe(true)
  await user.click(company)
  await user.click(dialog.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(row.queryByText('Company')).toBeNull())
  expect(row.getByText('Leading')).toBeTruthy()
  expect(api.saveMeasurable).toHaveBeenLastCalledWith(expect.objectContaining({ tags: ['leading'], rev: 2 }))
})

it('displays tags on a shared read-only measurable in a private meeting', async () => {
  api.getMeetingScorecard.mockResolvedValue(list({ ...measurable, tags: ['company', 'leading'], readOnly: true }))
  render(<Scorecard embedded meetingId="meeting" meetingDate="2026-12-17" />)
  const row = within(await screen.findByRole('rowheader'))
  expect(row.getByText('Company')).toBeTruthy()
  expect(row.getByText('Leading')).toBeTruthy()
  expect(row.getByRole<HTMLButtonElement>('button', { name: measurable.title }).disabled).toBe(true)
})
