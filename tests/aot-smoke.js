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
  const installer = Bun.spawn([process.execPath, 'resource/install.js',
    '--id', 'aottest', '--name', 'Test', '--email', 'test@example.com', '--password', password,
  ], { env: { ...process.env, DATA_PATH: directory }, stdout: 'ignore', stderr: 'inherit' })
  assert.equal(await installer.exited, 0)
  assert.ok(await Bun.file(join(directory, 'preference.json')).exists())

  server = Bun.spawn(source ? [process.execPath, 'server/main.js'] : ['./dist/baguni'], {
    env: { ...process.env, DATA_PATH: directory, HOST: '127.0.0.1', PORT: '0', NODE_ENV: 'production' },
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

  if (!source) assert.match(await (await request('/')).text(), /<html/i)
  const credentials = new FormData()
  credentials.set('id', 'aottest')
  credentials.set('password', password)
  const login = await request('/api/login/', { method: 'POST', body: credentials })
  const cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')
  const checkSession = () => fetch(base + '/api/check/', { method: 'POST', headers: { cookie } })
  assert.equal((await checkSession()).status, 200)
  const authorization = (await login.json()).data.accessToken
  assert.ok(authorization)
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
