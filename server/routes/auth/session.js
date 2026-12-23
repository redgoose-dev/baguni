import { pref } from '../../classes/Preference.js'
import { db } from '../../libs/db.js'
import { createToken, jwtToToken } from '../../libs/token.js'
import { setResponse } from '../../libs/service.js'
import * as cookie from '../../libs/cookie.js'

export function loginResponse(req, provider, save)
{
  const { user_password, ...account } = provider
  const { id, user_id } = account
  const jti = crypto.randomUUID()
  const access = createToken('access', { id, user_id, jti })
  const refresh = createToken('refresh', { id, jti })
  db.run(`INSERT INTO tokens (refresh, access, expired, name, created_at)
    VALUES (?, ?, ?, 'login', CURRENT_TIMESTAMP)`, [refresh.value, access.value, refresh.parse.exp])

  const accessToken = jwtToToken(access.value)
  cookie.save(req, 'access', accessToken, save ? access.parse.exp : undefined)
  cookie.save(req, 'refresh', refresh.value, save ? refresh.parse.exp : undefined)
  return setResponse({
    message: '로그인 성공',
    data: {
      accessToken,
      refreshToken: refresh.value,
      account,
      preference: { ...pref.output, version: pref.version },
      url: Bun.env.URL_PATH,
    },
  })
}
