import { afterEach, beforeEach, expect, test } from 'bun:test'
import { createPinia, setActivePinia } from 'pinia'
import { authStore } from '../client/store/index.js'
import { request } from '../client/libs/api.js'

const originalFetch = globalThis.fetch
const session = { accessToken: 'old', account: { id: 1 }, preference: {} }
const denied = () => Response.json({ message: 'Unauthorized' }, { status: 401 })
let auth

beforeEach(() => {
  setActivePinia(createPinia())
  auth = authStore()
  auth.setup(session)
})
afterEach(() => {
  globalThis.fetch = originalFetch
  auth.destroy()
})

test('동시 401은 한 번만 갱신하고 새 토큰으로 각각 한 번 재시도한다', async () => {
  const calls = []
  globalThis.fetch = async (url, options) => {
    if (url === '/api/check/')
    {
      calls.push('check')
      await Bun.sleep(10)
      return Response.json({ data: { ...session, accessToken: 'new' } })
    }
    const token = options.headers.get('authorization')
    calls.push(token)
    return token === 'new' ? Response.json({ ok: true }) : denied()
  }
  const result = await Promise.all([request('/asset/'), request('/collection/')])
  expect(result).toEqual([{ ok: true }, { ok: true }])
  expect(calls).toEqual(['old', 'old', 'check', 'new', 'new'])
})

test.each([true, false])('갱신 성공 여부 %s, 최종 401은 추가 재시도 없이 전달한다', async success => {
  let checks = 0
  let requests = 0
  globalThis.fetch = async url => {
    if (url === '/api/check/')
    {
      checks++
      return success ? Response.json({ data: { ...session, accessToken: 'new' } }) : denied()
    }
    requests++
    return denied()
  }
  await expect(request('/asset/')).rejects.toMatchObject({ status: 401 })
  expect(checks).toBe(1)
  expect(requests).toBe(success ? 2 : 1)
  if (!success) expect(auth.token).toBe('')
})

test('로그아웃 응답 전에는 계정을 유지하고 성공 후 정리한다', async () => {
  const response = Promise.withResolvers()
  globalThis.fetch = () => response.promise
  const logout = auth.logout()
  expect(auth.token).toBe('old')
  response.resolve(Response.json({ ok: true }))
  await logout
  expect(auth.account).toBeNull()
  expect(auth.token).toBe('')
})

test('로그아웃 서버 오류를 호출자에게 전달하고 재시도할 수 있다', async () => {
  globalThis.fetch = async () => Response.json({}, { status: 500 })
  await expect(auth.logout()).rejects.toMatchObject({ status: 500 })
  expect(auth.token).toBe('old')
})

test('갱신 도중 시작한 요청도 갱신 실패 시 전송하지 않는다', async () => {
  const checking = Promise.withResolvers()
  const release = Promise.withResolvers()
  const calls = []
  globalThis.fetch = async url => {
    calls.push(url)
    if (url === '/api/check/')
    {
      checking.resolve()
      await release.promise
    }
    return denied()
  }
  const first = request('/asset/')
  await checking.promise
  const waiting = request('/collection/')
  release.resolve()
  const results = await Promise.allSettled([first, waiting])
  expect(results.map(result => result.reason.status)).toEqual([401, 401])
  expect(calls).toEqual(['/api/asset/', '/api/check/'])
})

test('다른 계정으로 전환한 뒤 이전 요청을 재전송하지 않는다', async () => {
  const pending = Promise.withResolvers()
  let requests = 0
  globalThis.fetch = () => {
    requests++
    return pending.promise
  }
  const first = request('/asset/')
  auth.setup({ ...session, accessToken: 'other', account: { id: 2 } })
  pending.resolve(denied())
  await expect(first).rejects.toMatchObject({ status: 401 })
  expect(requests).toBe(1)
  expect(auth.token).toBe('other')
})
