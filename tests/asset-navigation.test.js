import { expect, test } from 'bun:test'
import { effectScope, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useAssetList } from '../client/pages/asset/use-asset-list.js'

async function setup(load, reportError)
{
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: {} }],
  })
  await router.push('/?page=2')
  const scope = effectScope()
  const route = { get query() { return router.currentRoute.value.query } }
  const list = scope.run(() => useAssetList(route, router, load, reportError))
  return { router, scope, list }
}

test('2→1 이동, 뒤로 가기, 필터 초기화에서 URL과 목록 페이지가 일치한다', async () => {
  const calls = []
  const { list, scope, router } = await setup(async query => {
    calls.push(query)
    return { index: [query.page], total: 2 }
  })
  try
  {
    await list.navigate(1)
    await nextTick()
    expect(router.currentRoute.value.query.page).toBeUndefined()
    expect(list.queryParams.value.page).toBe(1)
    expect(list.data.index).toEqual([1])
    const back = new Promise(resolve => {
      const off = router.afterEach(() => { off(); resolve() })
    })
    router.back()
    await back
    await nextTick()
    expect(list.queryParams.value.page).toBe(2)
    expect(list.data.index).toEqual([2])
    await list.navigate(1, '한글 & test')
    expect(list.queryParams.value.q).toBe('한글 & test')
    await list.updateFilters(true)
    expect(list.queryParams.value).toEqual({ page: 1, q: '' })
    await list.updateFilters()
    expect(calls.map(query => query.page)).toEqual([2, 1, 2, 1, 1, 1])
    for (const page of ['0', '-1', '1.5', 'abc', ['2', '3']])
    {
      await router.push({ query: { page } })
      expect(list.queryParams.value.page).toBe(1)
    }
  }
  finally { scope.stop() }
})

test('빠른 검색에서 이전 성공·오류·로딩 종료가 최신 결과를 바꾸지 않는다', async () => {
  const requests = new Map()
  const errors = []
  const { list, scope } = await setup(({ q }) => {
    const pending = Promise.withResolvers()
    requests.set(q, pending)
    return pending.promise
  }, error => errors.push(error))
  try
  {
    await list.navigate(1, 'first')
    await list.navigate(1, 'last')
    requests.get('').reject(new Error('stale'))
    await nextTick()
    expect(list.data.loading).toBe(true)
    requests.get('last').resolve({ index: ['last'], total: 1 })
    await nextTick()
    expect(list.data.loading).toBe(false)
    requests.get('first').resolve({ index: ['first'], total: 7 })
    await nextTick()
    expect(list.data.index).toEqual(['last'])
    expect(list.data.total).toBe(1)
    expect(errors).toEqual([])
  }
  finally { scope.stop() }
})
