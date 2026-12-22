import { computed, onScopeDispose, reactive, watch } from 'vue'

export function useAssetList(route, router, load, reportError)
{
  const queryParams = computed(() => {
    const { page, q } = route.query
    const number = typeof page === 'string' ? Number(page) : 1
    return {
      page: Number.isSafeInteger(number) && number > 0 ? number : 1,
      q: typeof q === 'string' ? q : '',
    }
  })
  const data = reactive({ loading: true, total: 0, index: [] })
  let generation = 0

  async function refresh()
  {
    const current = ++generation
    data.loading = true
    try
    {
      const result = await load(queryParams.value)
      if (current !== generation) return
      data.total = result?.total ?? 0
      data.index = result?.index ?? []
    }
    catch (error)
    {
      if (current === generation) reportError(error)
    }
    finally
    {
      if (current === generation) data.loading = false
    }
  }

  watch([() => queryParams.value.page, () => queryParams.value.q], refresh, { immediate: true })
  onScopeDispose(() => { generation++ })

  function navigate(page, q = queryParams.value.q)
  {
    return router.push({ query: { ...route.query, page: page > 1 ? page : undefined, q: q || undefined } })
  }

  function updateFilters(reset = false)
  {
    const { page, q } = queryParams.value
    const keyword = reset ? '' : q
    // URL이 그대로면 watcher가 실행되지 않으므로 직접 갱신한다.
    if (page === 1 && q === keyword) return refresh()
    return navigate(1, keyword)
  }

  return { queryParams, data, refresh, navigate, updateFilters }
}
