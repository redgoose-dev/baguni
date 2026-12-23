/**
 * [GET] /token/
 *
 * 토큰목록
 */

import { listOrder } from '@/libs/list.js'
import ServiceError from '@/classes/ServiceError.js'
import { pref } from '@/classes/Preference.js'
import { getQuery } from '@/libs/server.js'
import { onRequest, onResponse, setResponse } from '@/libs/service.js'
import { tables, getItems } from '@/libs/db.js'
import { TOKEN_TYPE } from '@/libs/assets.js'
import { checkAuthorization, jwtToToken, decodeToken } from '@/libs/token.js'
import { dateFormat } from '@/libs/strings.js'

export default async (req, _ctx) => {

  let response

  // trigger request event
  await onRequest(req, _ctx)

  try
  {
    checkAuthorization(req)
    const { order, sort, page, size, q, include_expired } = getQuery(req.url)
    const includeExpired = include_expired === '1'
    const limit = Number.isSafeInteger(Number(size)) && Number(size) > 0 ? Number(size) : pref.token.pagePerCount
    const current = Number.isSafeInteger(Number(page)) && Number(page) > 0 ? Number(page) : 1
    const offset = (current - 1) * limit

    // 로그인 행의 expired는 refresh 만료 시각이다. 목록에는 access JWT의 만료 기준을 적용한다.
    const rows = getItems({
      table: tables.tokens,
      fields: [ 'id', 'name', 'access', 'expired', 'created_at' ],
      where: q ? "name LIKE '%' || $q || '%'" : '',
      values: q ? { '$q': q } : {},
      ...listOrder(tables.tokens, order, sort),
    }).data
    const index = []
    let total = 0
    for (const row of rows)
    {
      const parsed = row.expired && decodeToken(TOKEN_TYPE.ACCESS, row.access)
      if (!includeExpired && !parsed?.exp) continue
      total++
      if (total <= offset || index.length >= limit) continue
      index.push({
        id: row.id,
        token: jwtToToken(row.access),
        expired: parsed?.exp ? dateFormat(new Date(parsed.exp * 1000), '{yyyy}-{MM}-{dd} {hh}:{mm}:{ss}') : null,
        name: row.name,
        created_at: row.created_at,
      })
    }

    // set response
    response = setResponse({
      message: '토큰 데이터 목록',
      data: {
        total,
        index,
      },
    })
  }
  catch (_e)
  {
    response = setResponse(new ServiceError('토큰 데이터를 가져오지 못했습니다.', {
      status: _e.status,
      text: _e.statusText || _e.message,
      url: `${req.method} ${req.url}`,
    }))
  }

  // trigger response event
  await onResponse(req, response, _ctx)

  return response

}
