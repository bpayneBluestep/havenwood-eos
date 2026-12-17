// @vitest-environment jsdom
import {afterEach, beforeEach, expect, it, vi} from 'vitest'
import {clearReadCache, get, peekRead, post, prefetchStartupReads} from './api'

function jsonResponse(data: unknown) {
  return {
    ok: true,
    status: 200,
    redirected: false,
    json: async () => ({ok: true, data}),
  } as Response
}

beforeEach(() => {
  clearReadCache()
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  clearReadCache()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('shares one in-flight read and reuses it briefly', async () => {
  const fetchMock = vi.mocked(fetch)
  let release: (value: Response) => void = () => {}
  fetchMock.mockImplementation(() => new Promise(resolve => { release = resolve }))

  const first = get('my90')
  const second = get('my90')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  release(jsonResponse({todos: []}))
  await expect(first).resolves.toEqual({todos: []})
  await expect(second).resolves.toEqual({todos: []})
  expect(peekRead('my90')).toEqual({todos: []})

  await expect(get('my90')).resolves.toEqual({todos: []})
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('refetches after the reuse window and after a write', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-16T00:00:00Z'))
  const fetchMock = vi.mocked(fetch)
  fetchMock.mockResolvedValue(jsonResponse({rows: [1]}))

  await get('rocks', {companyId: 'team'})
  expect(fetchMock).toHaveBeenCalledTimes(1)

  vi.setSystemTime(new Date('2026-12-16T00:00:03Z'))
  fetchMock.mockResolvedValue(jsonResponse({rows: [2]}))
  await expect(get('rocks', {companyId: 'team'})).resolves.toEqual({rows: [2]})
  expect(fetchMock).toHaveBeenCalledTimes(2)

  fetchMock.mockResolvedValueOnce(jsonResponse({saved: true}))
  await post('saveRock', {id: 'r1'})
  expect(peekRead('rocks', {companyId: 'team'})).toBeUndefined()

  fetchMock.mockResolvedValueOnce(jsonResponse({rows: [3]}))
  await expect(get('rocks', {companyId: 'team'})).resolves.toEqual({rows: [3]})
})

it.each(['saveRock', 'archiveRock', 'moveRockQuarter'])('does not reuse a read started before %s', async action => {
  const fetchMock = vi.mocked(fetch)
  let release: (value: Response) => void = () => {}
  fetchMock.mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
  const params = {companyId: 'team'}
  const before = get('rocks', params)

  fetchMock.mockResolvedValueOnce(jsonResponse({id: 'r1'}))
  await post(action, {companyId: 'team', id: 'r1'})
  release(jsonResponse({rows: ['before write']}))
  await before

  expect(peekRead('rocks', params)).toBeUndefined()
  fetchMock.mockResolvedValueOnce(jsonResponse({rows: ['after write']}))
  await expect(get('rocks', params)).resolves.toEqual({rows: ['after write']})
})

it('keeps cached reads across a live-session presence write', async () => {
  const fetchMock = vi.mocked(fetch)
  fetchMock.mockResolvedValueOnce(jsonResponse({rows: ['rock']}))
  await get('rocks', {companyId: 'team'})
  fetchMock.mockResolvedValueOnce(jsonResponse({ok: true}))
  await post('liveSessionAction', {command: 'presence'})
  expect(peekRead('rocks', {companyId: 'team'})).toEqual({rows: ['rock']})

  fetchMock.mockResolvedValueOnce(jsonResponse({ok: true}))
  await post('liveSessionAction', {command: 'pause'})
  expect(peekRead('rocks', {companyId: 'team'})).toBeUndefined()
})

it('starts dashboard reads together', async () => {
  const fetchMock = vi.mocked(fetch)
  fetchMock.mockResolvedValue(jsonResponse({me: {id: 'a'}}))
  prefetchStartupReads('/')
  expect(fetchMock.mock.calls.map(call => String(call[0]))).toEqual([
    '/b/traction?action=bootstrap',
    '/b/traction?action=my90',
  ])
})

it('starts the current tool read beside bootstrap when a team is remembered', async () => {
  const fetchMock = vi.mocked(fetch)
  fetchMock.mockResolvedValue(jsonResponse({rows: []}))
  localStorage.setItem('hw-eos-company', 'team')
  prefetchStartupReads('/scorecard')
  expect(fetchMock.mock.calls.map(call => String(call[0]))).toEqual([
    '/b/traction?action=bootstrap',
    '/b/traction?action=scorecard&companyId=team&cadence=weekly&periods=13',
  ])
  localStorage.removeItem('hw-eos-company')
})
