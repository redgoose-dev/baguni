import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const directory = await mkdtemp(join(tmpdir(), 'baguni-passkey-'))
let server, browser, container
try
{
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  probe.close()
  await once(probe, 'close')
  const origin = `http://localhost:${port}`
  const env = {
    ...process.env, DATA_PATH: directory, HOST: '127.0.0.1', PORT: String(port),
    URL_PATH: origin, PASSKEY_ORIGIN: origin, COOKIE_DOMAIN: 'localhost', NODE_ENV: 'production',
  }
  const password = crypto.randomUUID()
  const install = ['install', '--id', 'passkeytest', '--name', 'Test',
    '--email', 'test@example.com', '--password', password]
  const arch = process.argv[2]
  if (arch)
  {
    assert.ok(['arm64', 'amd64'].includes(arch))
    container = execFileSync('docker', ['run', '-d', '--rm', '--platform', 'linux/' + arch,
      '-p', `127.0.0.1:${port}:80`, '--tmpfs', '/app/data', '-e', 'URL_PATH=' + origin,
      'baguni:restart-' + arch], { encoding: 'utf8' }).trim()
    execFileSync('docker', ['exec', container, './dist/baguni', ...install], { stdio: 'ignore' })
  }
  else
  {
    execFileSync('./dist/baguni', install, { env, stdio: 'ignore' })
    server = spawn('./dist/baguni', [], { env, stdio: ['ignore', 'pipe', 'inherit'] })
    await once(server.stdout, 'data', { signal: AbortSignal.timeout(15000) })
    server.stdout.resume()
  }
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort())
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: {
    protocol: 'ctap2', transport: 'internal', hasResidentKey: true,
    hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
  } })
  const button = name => page.getByRole('button', { name, exact: true })
  async function submit(label, path, status = 200)
  {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url() === origin + '/api/passkey/' + path && r.request().method() !== 'GET'),
      button(label).click(),
    ])
    assert.equal(response.status(), status, path)
    return response
  }

  await page.goto(origin + '/login/')
  await button('패스키로 로그인').waitFor()
  assert.equal(await page.locator('.login-body button').count(), 2)
  assert.equal(await page.locator('#id, #password').count(), 0)
  await button('비밀번호로 로그인').click()
  await page.locator('#id:focus').waitFor()
  await button('패스키로 로그인').waitFor()
  await page.locator('#id').fill('passkeytest')
  await page.locator('#password').fill(password)
  const passwordLogin = page.waitForResponse(origin + '/api/login/')
  await button('로그인').click()
  const { data: session } = await (await passwordLogin).json()
  await page.waitForURL(origin + '/')
  await page.goto(origin + '/account/')
  const editor = page.getByRole('dialog', { name: '계정 수정하기' })
  await button('계정편집').click()
  await editor.locator('#name').fill('Cancelled')
  await editor.press('Escape')
  await editor.waitFor({ state: 'detached' })
  await button('계정편집').click()
  assert.equal(await editor.locator('#name').inputValue(), 'Test')
  await editor.locator('#name').fill('Updated name')
  await button('계정 수정하기').click()
  await editor.waitFor({ state: 'detached' })
  await page.locator('.accounts .index').getByText('Updated name').waitFor()
  assert.equal(page.url(), origin + '/account/')

  const token = await page.request.put(origin + '/api/token/', {
    headers: { authorization: session.accessToken },
    multipart: { name: 'Expired test', expires: '1d' },
  })
  const tokenId = (await token.json()).data.id
  const revoked = await page.request.delete(origin + '/api/token/' + tokenId + '/', {
    headers: { authorization: session.accessToken },
  })
  assert.equal(revoked.status(), 200)
  await page.goto(origin + '/token/')
  const expired = page.getByText('Expired test', { exact: true })
  await page.locator('.token .index').waitFor()
  assert.equal(await expired.count(), 0)
  await page.getByText('만료된 토큰 포함').click()
  await expired.waitFor()
  await page.getByText('만료된 토큰 포함').click()
  await page.locator('.token .index').waitFor()
  await expired.waitFor({ state: 'detached' })
  await page.goto(origin + '/account/')
  const heading = count => page.getByRole('heading', {
    name: `${count}개의 패스키`,
    exact: true,
  })
  await heading(0).waitFor()
  await button('패스키 추가').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('패스키 이름').fill('취소할 이름')
  await dialog.getByLabel('현재 비밀번호').fill('cancel')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  await button('패스키 추가').click()
  assert.equal(await dialog.getByLabel('패스키 이름').inputValue(), '')
  assert.equal(await dialog.getByLabel('현재 비밀번호').inputValue(), '')
  await dialog.getByLabel('패스키 이름').fill('Test key')
  await page.getByLabel('현재 비밀번호').fill('incorrect')
  await submit('패스키 등록', 'register/options/', 403)
  await dialog.getByRole('alert').waitFor()
  assert.equal(await dialog.getByLabel('패스키 이름').inputValue(), 'Test key')
  await page.getByLabel('현재 비밀번호').fill(password)
  await submit('패스키 등록', 'register/')
  await dialog.waitFor({ state: 'detached' })
  await heading(1).waitFor()
  await page.getByText('Test key', { exact: true }).waitFor()
  assert.equal(await page.locator('.accounts__body > .index + .passkeys > header + .passkeys__body li').count(), 1)

  const row = await page.locator('.passkeys li').boundingBox()
  const details = await page.locator('.passkeys .details').boundingBox()
  assert.ok(details.width > row.width / 2)

  // 다른 계정은 등록된 패스키를 열람하거나 삭제할 수 없다.
  const second = await browser.newContext()
  const other = { id: 'second', name: 'Other', email: 'other@example.com', password: crypto.randomUUID() }
  const created = await second.request.put(origin + '/api/provider/', {
    headers: { authorization: session.accessToken }, multipart: other,
  })
  assert.equal(created.status(), 200)
  const otherLogin = await second.request.post(origin + '/api/login/', { multipart: other })
  const headers = { origin, authorization: (await otherLogin.json()).data.accessToken }
  const list = await second.request.get(origin + '/api/passkey/', { headers })
  assert.deepEqual((await list.json()).data, [])
  const refused = await second.request.delete(origin + '/api/passkey/1/', { headers, data: { password: other.password } })
  assert.equal(refused.status(), 404)
  await second.close()
  await page.context().clearCookies()
  await page.goto(origin + '/login/')
  const login = await submit('패스키로 로그인', 'login/')
  await page.waitForURL(origin + '/')
  const replay = await page.request.post(origin + '/api/passkey/login/', {
    headers: { origin }, data: login.request().postDataJSON(),
  })
  assert.equal(replay.status(), 400)
  await page.goto(origin + '/account/')
  await page.getByText(/마지막 사용/).waitFor()
  await page.locator('.passkeys').getByText('삭제', { exact: true }).click()
  await page.getByLabel('현재 비밀번호').fill(password)
  await dialog.getByText(/Test key/).waitFor()
  await button('취소').click()
  await dialog.waitFor({ state: 'detached' })
  await heading(1).waitFor()
  await page.locator('.passkeys').getByText('삭제', { exact: true }).click()
  assert.equal(await dialog.getByLabel('현재 비밀번호').inputValue(), '')
  await dialog.getByLabel('현재 비밀번호').fill(password)
  await submit('패스키 삭제', '1/')
  await dialog.waitFor({ state: 'detached' })
  await heading(0).waitFor()
  await page.getByText('Test key', { exact: true }).waitFor({ state: 'detached' })
  await page.context().clearCookies()
  await page.goto(origin + '/login/')
  await button('비밀번호로 로그인').click()
  await submit('패스키로 로그인', 'login/', 400)
  assert.equal((await page.request.post(origin + '/api/check/')).status(), 401)
  await page.route('**/api/passkey/status/', route => route.fulfill({ json: { data: { origin: null } } }))
  await page.reload()
  await page.locator('#password').waitFor()
  assert.equal(await button('패스키로 로그인').count(), 0)
  console.log('Passkey browser OK')
}
finally
{
  await browser?.close()
  if (server && server.exitCode === null && !server.signalCode)
  {
    server.kill('SIGTERM')
    await once(server, 'exit')
  }
  if (container) execFileSync('docker', ['stop', container])
  await rm(directory, { recursive: true, force: true })
}
