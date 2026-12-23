// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {cleanup, render, screen, within, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  getHeadlines: vi.fn(),
  saveHeadline: vi.fn(),
  markHeadlineRead: vi.fn(),
  reviewMeetingHeadline: vi.fn(),
  getHeadlineCascadeTeams: vi.fn(),
  cascadeHeadline: vi.fn(),
}))
const state = vi.hoisted(() => ({current: {} as any}))
vi.mock('../api', async () => ({...await vi.importActual('../api'), ...api}))
vi.mock('../state', () => ({useApp: () => state.current}))
import Headlines from './Headlines'

const company = {id: 'source', name: 'Source team', settings: {scorecardCadences: ['weekly'], fiscalYearStartMonth: 1}, periods: {quarter: '2026-Q4'}}
const people = [{id: 'a', name: 'Owner A'}]
const head = {type: 'customer' as const, permanent: true, readDate: null, sourceUrl: '', rev: 1, createdByName: 'Owner A', companyId: 'source'}

function labels() {
  return Array.from(document.querySelectorAll('.permanent-headline>.rowitem__title-link')).map(node => node.textContent)
}

beforeEach(() => {
  vi.clearAllMocks()
  state.current = {company, team: people, me: {id: 'a', name: 'Owner A'}, nameOf: () => 'Owner A', companies: [company], itemTeamMapping: true}
  api.getHeadlineCascadeTeams.mockResolvedValue({rows: []})
  api.reviewMeetingHeadline.mockResolvedValue({})
})
afterEach(cleanup)

describe('permanent headline organization', () => {
  it('keeps newest, oldest, and author sorts and adds custom order', async () => {
    api.getHeadlines.mockResolvedValue({rows: [
      {...head, id: 'a', body: 'Older review', createdByName: 'Zoe', createdAt: '2026-10-01'},
      {...head, id: 'b', body: 'Newer review', createdByName: 'Amy', createdAt: '2026-11-01'},
    ]})
    render(<Headlines embedded/>)
    await screen.findByText('Newer review')
    expect(labels()).toEqual(['Newer review', 'Older review'])
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText('Sort permanent headlines'), 'oldest')
    expect(labels()).toEqual(['Older review', 'Newer review'])
    await user.selectOptions(screen.getByLabelText('Sort permanent headlines'), 'author')
    expect(labels()).toEqual(['Newer review', 'Older review'])
    expect(screen.getByRole('option', {name: 'Custom order'})).toBeTruthy()
    expect(screen.getAllByRole('button', {name: 'Drop to Issues'})).toHaveLength(2)
    expect(screen.getAllByRole('button', {name: 'Cascade'})).toHaveLength(2)
  })

  it('moves a permanent headline and saves the team order', async () => {
    let rows = [
      {...head, id: 'a', body: 'People Risks', createdAt: '2026-12-03'},
      {...head, id: 'b', body: 'Team Commitments', createdAt: '2026-12-02'},
      {...head, id: 'c', body: 'SLC Updates', createdAt: '2026-12-01'},
    ]
    api.getHeadlines.mockImplementation(async () => ({rows}))
    api.saveHeadline.mockImplementation(async (fields: any) => {
      rows = rows.map(row => row.id === fields.id ? {...row, ...fields, rev: row.rev + 1} : row)
      return rows.find(row => row.id === fields.id)
    })
    render(<Headlines/>)
    await screen.findByText('People Risks')
    expect(labels()).toEqual(['People Risks', 'Team Commitments', 'SLC Updates'])
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Move down: People Risks'}))
    await waitFor(() => expect(api.saveHeadline).toHaveBeenCalled())
    await waitFor(() => expect(labels()).toEqual(['Team Commitments', 'People Risks', 'SLC Updates']))
    expect((screen.getByLabelText('Sort permanent headlines') as HTMLSelectElement).value).toBe('custom')
    expect(api.saveHeadline).toHaveBeenCalledWith(expect.objectContaining({
      id: 'a',
      companyId: 'source',
      permanentOrders: expect.objectContaining({source: 2}),
    }))
    await user.selectOptions(screen.getByLabelText('Sort permanent headlines'), 'newest')
    expect(labels()).toEqual(['People Risks', 'Team Commitments', 'SLC Updates'])
    await user.selectOptions(screen.getByLabelText('Sort permanent headlines'), 'custom')
    expect(labels()).toEqual(['Team Commitments', 'People Risks', 'SLC Updates'])
    cleanup()
    render(<Headlines/>)
    await screen.findByText('People Risks')
    await userEvent.setup().selectOptions(screen.getByLabelText('Sort permanent headlines'), 'custom')
    expect(labels()).toEqual(['Team Commitments', 'People Risks', 'SLC Updates'])
    expect((rows.find(row => row.id === 'a') as {permanentOrders?: Record<string, number>}).permanentOrders).toEqual({source: 2})
  })

  it('groups custom-ordered headlines into collapsible sections', async () => {
    api.getHeadlines.mockResolvedValue({rows: [
      {...head, id: 'a', body: 'People Risks', createdAt: '2026-12-03', permanentOrders: {source: 1}, permanentGroups: {source: 'People'}},
      {...head, id: 'b', body: 'SLC Updates', createdAt: '2026-12-02', permanentOrders: {source: 2}},
      {...head, id: 'c', body: 'Hope Group On Call', createdAt: '2026-12-01', permanentOrders: {source: 3}, permanentGroups: {source: 'People'}},
    ]})
    render(<Headlines embedded/>)
    await screen.findByText('People Risks')
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText('Sort permanent headlines'), 'custom')
    const peopleSection = screen.getByRole('region', {name: 'People'})
    expect(within(peopleSection).getByText('People Risks')).toBeTruthy()
    expect(within(peopleSection).getByText('Hope Group On Call')).toBeTruthy()
    expect(screen.getByRole('region', {name: 'Uncategorized'})).toBeTruthy()
    await user.click(within(peopleSection).getByRole('button', {expanded: true}))
    expect(within(peopleSection).queryByText('People Risks')).toBeNull()
    expect(screen.getByRole('checkbox', {name: 'Reviewed: SLC Updates'})).toBeTruthy()
    expect(screen.getByRole('button', {name: 'Drop to Issues'})).toBeTruthy()
    expect(screen.getByRole('button', {name: 'Cascade'})).toBeTruthy()
    expect(screen.getByRole('button', {name: '+ Permanent headline'})).toBeTruthy()
  })

  it('saves a section from the permanent headline editor', async () => {
    api.getHeadlines.mockResolvedValue({rows: []})
    api.saveHeadline.mockResolvedValue({id: 'new'})
    render(<Headlines/>)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: '+ Permanent headline'}))
    await user.type(screen.getByLabelText('Headline'), 'Weekly review')
    await user.type(screen.getByLabelText('Section'), 'People')
    await user.click(screen.getByRole('button', {name: 'Add headline'}))
    await waitFor(() => expect(api.saveHeadline).toHaveBeenCalledWith(expect.objectContaining({
      permanent: true,
      body: 'Weekly review',
      permanentGroup: 'People',
      permanentGroups: {source: 'People'},
    })))
  })
})
