import { ofetch } from 'ofetch'
import { authStore } from '../store/index.js'

let instance
let refreshing

export const apiPath = `/api`

function setup()
{
  const auth = authStore()
  instance = ofetch.create({
    baseURL: apiPath,
    retry: 0,
    responseType: 'json',
    onRequest({ options })
    {
      if (auth.token)
      {
        options.headers.set('Authorization', auth.token)
      }
    },
    onResponseError(ctx)
    {
      const err = new Error(ctx.response?._data?.message || 'Invalid error.')
      err.code = ctx.response.status
      ctx.error = err
    },
  })
}

/**
 * 쿼리 스트링 값 준비를 위하여 값을 정리한다.
 */
function filteringQuery(query)
{
  if (!query) return {}
  Object.entries(query).forEach(([ key, value ]) => {
    if (value === undefined)
    {
      delete query[key]
      return
    }
    query[key] = String(value)
  })
  return query
}

/**
 * api 인스턴스를 못쓰도록 삭제한다.
 */
export function destroyApi()
{
  instance = undefined
}

/**
 * form data
 * @param {object} src
 * @return {FormData}
 */
export function formData(src)
{
  if (!src) return null
  let data = new FormData()
  Object.keys(src).forEach(o => data.append(o, src[o]))
  return data
}

async function refreshSession(auth, token, error)
{
  const accountId = auth.account?.id
  try
  {
    if (!(await auth.checkin(true)) || auth.account?.id !== accountId)
    {
      if (auth.token === token) auth.destroy()
      throw error
    }
  }
  finally
  {
    refreshing = undefined
  }
}

/**
 * 요청 (request)
 * @param {string} url
 * @param {object} [options]
 * @param {'get'|'post'|'put'|'delete'} [options.method]
 * @param {?object} [options.query]
 * @param {?object} [options.body]
 * @param {?object} [options.headers]
 * @return {Promise<any>}
 */
export async function request(url, options = {})
{
  const auth = authStore()
  if (refreshing) await refreshing
  if (!instance) setup()
  const token = auth.token
  const accountId = auth.account?.id
  const config = {
    method: options.method,
    query: filteringQuery(options.query),
    body: options.body,
    headers: options.headers || {},
  }
  try
  {
    return await instance(url, config)
  }
  catch (error)
  {
    if (error.status !== 401 || !token || !auth.token || accountId !== auth.account?.id) throw error

    // 늦게 도착한 401은 이미 갱신된 토큰을 사용한다.
    if (auth.token === token)
    {
      refreshing ??= refreshSession(auth, token, error)
      await refreshing
    }
    if (!auth.token || accountId !== auth.account?.id) throw error
    if (!instance) setup()
    // 재시도 실패는 호출자에게 그대로 전달한다.
    return instance(url, config)
  }
}
