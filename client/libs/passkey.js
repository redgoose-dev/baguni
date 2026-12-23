import { browserSupportsWebAuthn, startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { ofetch } from 'ofetch'
import { apiPath, request } from './api.js'

export async function passkeySupport()
{
  if (!window.isSecureContext || !browserSupportsWebAuthn())
    return '패스키를 지원하는 브라우저에서 HTTPS 또는 localhost로 접속해 주세요.'
  try
  {
    const { data } = await ofetch(`${apiPath}/passkey/status/`, { retry: 0 })
    if (data.origin !== location.origin) return '접속 주소와 서버의 패스키 주소 설정이 일치하지 않습니다.'
    return ''
  }
  catch
  {
    return '패스키 설정을 확인하지 못했습니다.'
  }
}

export async function loginWithPasskey(save)
{
  const { data: optionsJSON } = await ofetch(`${apiPath}/passkey/login/options/`, { method: 'POST' })
  const response = await startAuthentication({ optionsJSON })
  const { data } = await ofetch(`${apiPath}/passkey/login/`, {
    method: 'POST',
    body: { response, save },
  })
  return data
}

export async function registerPasskey(name, password)
{
  const { data: optionsJSON } = await request('/passkey/register/options/', {
    method: 'POST',
    body: { name, password },
  })
  const response = await startRegistration({ optionsJSON })
  await request('/passkey/register/', {
    method: 'POST',
    body: { response },
  })
}

export function passkeyMessage(error)
{
  if (error.name === 'NotAllowedError' || error.name === 'AbortError')
    return '패스키 요청이 취소되었거나 시간이 초과되었습니다.'
  if (error.name === 'InvalidStateError') return '이미 등록된 패스키입니다.'
  return error.data?.message || '패스키를 사용할 수 없습니다. 다시 시도해 주세요.'
}
