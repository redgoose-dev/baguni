import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import sharp from 'sharp'
import { checkAssets } from './fixtures/asset-checks.js'

const source = process.argv.includes('--source')
const root = await mkdtemp(join(tmpdir(), 'baguni-check-'))
const directory = source ? relative(process.cwd(), root) : root
let server
try
{
  const password = crypto.randomUUID()
  if (!source)
  {
    // 대화형 설치와 삭제는 서버가 쓰는 데이터와 분리한 임시 경로에서만 검사한다.
    const scratch = join(root, 'interactive')
    const run = (command, input) => {
      const result = Bun.spawnSync(['./dist/baguni', command], {
        env: { ...process.env, DATA_PATH: scratch },
        stdin: Buffer.from(input),
        timeout: 10000,
      })
      assert.equal(result.exitCode, 0, result.stderr.toString())
    }
    run('install', `y\ncliuser\ncli@example.com\nTester\n${password}\n`)
    const installed = () => Bun.file(join(scratch, 'db.sqlite')).exists()
    assert.ok(await installed())
    run('uninstall', 'n\n')
    assert.ok(await installed())
    run('uninstall', 'y\n')
    assert.equal(await installed(), false)
  }
  const install = source ? [process.execPath, 'resource/install.js'] : ['./dist/baguni', 'install']
  const installer = Bun.spawn([...install,
    '--id', 'aottest', '--name', 'Test', '--email', 'test@example.com', '--password', password,
  ], { env: { ...process.env, DATA_PATH: directory }, stdout: 'ignore', stderr: 'inherit' })
  assert.equal(await installer.exited, 0)
  assert.ok(await Bun.file(join(directory, 'preference.json')).exists())

  server = Bun.spawn(source ? [process.execPath, 'server/main.js'] : ['./dist/baguni'], {
    env: { ...process.env, PASSKEY_ORIGIN: 'http://localhost', DATA_PATH: directory, HOST: '127.0.0.1', PORT: '0', NODE_ENV: 'production' },
    stdout: 'pipe', stderr: 'inherit',
  })
  const timer = setTimeout(() => server.kill('SIGKILL'), 20000)
  server.exited.then(() => clearTimeout(timer))
  const reader = server.stdout.getReader()
  let output = ''
  while (!output.match(/127\.0\.0\.1:\d+\D/))
  {
    const { value, done } = await reader.read()
    if (done) throw new Error('Test server failed to start ' + output)
    output += new TextDecoder().decode(value)
  }
  reader.releaseLock()
  const base = 'http://' + output.match(/127\.0\.0\.1:\d+/)[0]
  async function request(path, options)
  {
    const response = await fetch(base + path, options)
    if (!response.ok) throw new Error(`${path} ${response.status} ${await response.text()}`)
    return response
  }

  assert.equal((await request('/healthz')).status, 204)
  if (!source)
  {
    const probe = Bun.spawn(['./dist/baguni', 'healthcheck'], {
      env: { ...process.env, HOST: '127.0.0.1', PORT: new URL(base).port, DATA_PATH: directory },
    })
    assert.equal(await probe.exited, 0)
  }
  if (!source) assert.match(await (await request('/')).text(), /<html/i)
  const passkeys = base + '/api/passkey/'
  const origin = 'http://localhost'
  assert.equal((await fetch(passkeys)).status, 401)
  const challenge = await fetch(passkeys + 'login/options/', { method: 'POST', headers: { origin } })
  assert.equal(challenge.status, 200)
  assert.equal((await challenge.json()).data.userVerification, 'required')
  const mismatch = await fetch(passkeys + 'login/options/', { method: 'POST', headers: { origin: 'https://other.example' } })
  assert.equal(mismatch.status, 403)
  const credentials = new FormData()
  credentials.set('id', 'aottest')
  credentials.set('password', password)
  const login = await request('/api/login/', { method: 'POST', body: credentials })
  const cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')
  const checkSession = () => fetch(base + '/api/check/', { method: 'POST', headers: { cookie } })
  assert.equal((await checkSession()).status, 200)
  const authorization = (await login.json()).data.accessToken
  assert.ok(authorization)
  const list = await request('/api/passkey/', { headers: { authorization } })
  assert.deepEqual((await list.json()).data, [])
  const registration = await request('/api/passkey/register/options/', {
    method: 'POST', headers: { authorization, origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, name: 'Test device' }),
  })
  const { data } = await registration.json()
  assert.equal(data.rp.id, 'localhost')
  assert.equal(data.authenticatorSelection.residentKey, 'required')
  assert.equal(data.authenticatorSelection.userVerification, 'required')
  await checkAssets({ directory, base, authorization })
  assert.equal((await checkSession()).status, 401)
  server.kill('SIGTERM')
  assert.equal(await server.exited, 0)
  console.log(source ? 'Source OK' : 'AOT OK', process.platform, process.arch, Bun.version, sharp.versions.sharp)
}
finally
{
  if (server && server.exitCode === null && !server.signalCode) server.kill('SIGKILL')
  if (server) await server.exited
  await rm(root, { recursive: true, force: true })
}
