import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from '@simplewebauthn/server'
import { db } from '../../libs/db.js'
import { checkAuthorization } from '../../libs/token.js'
import { onRequest, onResponse } from '../../libs/service.js'
import { pref } from '../../classes/Preference.js'
import ServiceError from '../../classes/ServiceError.js'
import { verifyPassword } from './_lib.js'
import { loginResponse } from './session.js'

const ttl = 120
const pending = new Map()

function configuration()
{
  const { PASSKEY_ORIGIN, URL_PATH, NODE_ENV, VITE_PORT } = Bun.env
  try
  {
    const url = new URL(PASSKEY_ORIGIN || URL_PATH)
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost')) return
    if (!PASSKEY_ORIGIN && NODE_ENV === 'development' && url.hostname === 'localhost')
      url.port = VITE_PORT || '81'
    return { origin: url.origin, rpID: url.hostname, secure: url.protocol === 'https:' }
  }
  catch
  {
    return undefined
  }
}

function reject(message = '패스키 인증에 실패했습니다.', status = 400)
{
  throw new ServiceError(message, { status })
}

// 브라우저별 일회용 쿠키로 요청과 응답을 연결하고, 검증을 시작하기 전에 소비한다.
function challenge(req, config, action, entry)
{
  const key = (config.secure ? '__Host-' : '') + 'baguni-passkey-' + action
  const previous = req.cookies.get(key)
  const saved = pending.get(previous)
  pending.delete(previous)
  if (!entry)
  {
    if (!saved || saved.expires <= Date.now() || saved.action !== action)
      reject('패스키 요청이 만료되었습니다. 다시 시도해 주세요.')
    return saved
  }
  const now = Date.now()
  for (const [id, item] of pending)
  {
    if (item.expires > now) break
    pending.delete(id)
  }
  if (pending.size >= 1024) reject('잠시 후 다시 시도해 주세요.', 429)
  const id = crypto.randomUUID()
  pending.set(id, { ...entry, action, expires: now + ttl * 1000 })
  req.cookies.set(key, id, {
    httpOnly: true,
    secure: config.secure,
    sameSite: 'strict',
    path: '/',
    maxAge: ttl,
  })
}

function confirmPassword(id, password)
{
  const provider = db.query('SELECT * FROM provider WHERE id = ?').get(id)
  if (typeof password !== 'string' || !verifyPassword(password, provider?.user_password))
    reject('현재 비밀번호를 확인해 주세요.', 403)
  return provider
}

async function register(req, config, auth, body)
{
  const provider = confirmPassword(auth.id, body.password)
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 60) reject('패스키 이름을 1~60자로 입력해 주세요.')
  const keys = db.query('SELECT credential_id, user_handle FROM passkey WHERE provider_id = ? AND rp_id = ?')
    .all(auth.id, config.rpID)
  const handle = keys[0]?.user_handle || Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url')
  const options = await generateRegistrationOptions({
    rpName: pref.appName || 'BAGUNI',
    rpID: config.rpID,
    userID: Buffer.from(handle, 'base64url'),
    userName: provider.user_id,
    userDisplayName: provider.user_name || provider.user_id,
    excludeCredentials: keys.map(key => ({ id: key.credential_id })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    timeout: ttl * 1000,
  })
  challenge(req, config, 'register', {
    challenge: options.challenge,
    id: auth.id,
    token: auth.accessToken,
    handle,
    name,
  })
  return options
}

async function confirmRegistration(req, config, auth, response)
{
  const saved = challenge(req, config, 'register')
  if (saved.id !== auth.id || saved.token !== auth.accessToken) reject()
  const result = await verifyRegistrationResponse({
    response,
    expectedChallenge: saved.challenge,
    expectedOrigin: config.origin,
    expectedRPID: config.rpID,
    requireUserVerification: true,
  })
  if (!result.verified) reject()
  const { credential } = result.registrationInfo
  if (checkAuthorization(req).id !== saved.id) reject()
  const inserted = db.query(`INSERT INTO passkey
    (provider_id, rp_id, user_handle, credential_id, public_key, counter, name)
    VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(credential_id) DO NOTHING`)
    .run(saved.id, config.rpID, saved.handle, credential.id, credential.publicKey, credential.counter, saved.name)
  if (!inserted.changes) reject('이미 등록한 패스키입니다.', 409)
  return { id: inserted.lastInsertRowid }
}

async function login(req, config, { response, save })
{
  const saved = challenge(req, config, 'login')
  const key = db.query('SELECT * FROM passkey WHERE rp_id = ? AND credential_id = ?')
    .get(config.rpID, response?.id)
  if (!key || key.user_handle !== response.response?.userHandle) reject()
  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge: saved.challenge,
    expectedOrigin: config.origin,
    expectedRPID: config.rpID,
    requireUserVerification: true,
    credential: { id: key.credential_id, publicKey: new Uint8Array(key.public_key), counter: key.counter },
  })
  if (!result.verified) reject()
  return db.transaction(() => {
    const updated = db.query(`UPDATE passkey SET counter = ?, last_used_at = CURRENT_TIMESTAMP
      WHERE id = ? AND counter = ?`).run(result.authenticationInfo.newCounter, key.id, key.counter)
    const provider = db.query('SELECT * FROM provider WHERE id = ?').get(key.provider_id)
    if (!provider || !updated.changes) reject()
    return loginResponse(req, provider, save === true)
  })()
}

async function handle(req, action)
{
  const config = configuration()
  if (action === 'status') return { origin: config?.origin || null }
  if (!config || (req.method !== 'GET' && req.headers.get('origin') !== config.origin))
    reject('패스키의 서비스 주소 설정을 확인해 주세요.', 403)
  if (action === 'login-options')
  {
    const options = await generateAuthenticationOptions({
      rpID: config.rpID,
      userVerification: 'required',
      timeout: ttl * 1000,
    })
    challenge(req, config, 'login', { challenge: options.challenge })
    return options
  }
  if (action === 'login') return login(req, config, await req.json())

  const auth = checkAuthorization(req)
  if (action === 'list')
    return db.query(`SELECT id, name, created_at, last_used_at FROM passkey
      WHERE provider_id = ? AND rp_id = ? ORDER BY id DESC`).all(auth.id, config.rpID)

  const body = await req.json()
  if (action === 'register-options') return register(req, config, auth, body)
  if (action === 'register') return confirmRegistration(req, config, auth, body.response)
  if (action === 'delete')
  {
    confirmPassword(auth.id, body.password)
    const result = db.query('DELETE FROM passkey WHERE id = ? AND provider_id = ? AND rp_id = ?')
      .run(Number(req.params.id), auth.id, config.rpID)
    if (!result.changes) reject('등록된 패스키가 없습니다.', 404)
    return { removed: true }
  }
  reject()
}

export default async function passkey(req, ctx, action)
{
  await onRequest(req, ctx)
  let response
  try
  {
    const data = await handle(req, action)
    response = data instanceof Response ? data : Response.json({ data })
  }
  catch (error)
  {
    const known = error instanceof ServiceError
    response = Response.json({ message: known ? error.message : '패스키 요청을 처리하지 못했습니다.' },
      { status: known ? error.status : 400 })
  }
  response.headers.set('Cache-Control', 'no-store')
  await onResponse(req, response, ctx)
  return response
}
