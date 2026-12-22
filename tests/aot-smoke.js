import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

const directory = await mkdtemp(join(tmpdir(), 'baguni-aot-'))
let server
try
{
  const password = crypto.randomUUID()
  const installer = Bun.spawn([process.execPath, 'resource/install.js',
    '--id', 'aottest', '--name', 'Test', '--email', 'test@example.com', '--password', password,
  ], { env: { ...process.env, DATA_PATH: directory }, stdout: 'ignore', stderr: 'inherit' })
  assert.equal(await installer.exited, 0)
  assert.ok(await Bun.file(join(directory, 'preference.json')).exists())

  server = Bun.spawn(['./dist/baguni'], {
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
    if (done) throw new Error('AOT server failed to start ' + output)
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

  assert.match(await (await request('/')).text(), /<html/i)
  const credentials = new FormData()
  credentials.set('id', 'aottest')
  credentials.set('password', password)
  const login = await request('/api/login/', { method: 'POST', body: credentials })
  const authorization = (await login.json()).data.accessToken
  assert.ok(authorization)
  const body = new FormData()
  const png = new Uint8Array(await sharp({
    create: { width: 8, height: 8, channels: 3, background: 'red' },
  }).png().toBuffer())
  body.set('file', new File([png], 'upload.png', { type: 'image/png' }))
  body.set('title', 'AOT upload')
  body.set('mode', 'public')
  const upload = await request('/api/asset/', { method: 'PUT', headers: { authorization }, body })
  assert.equal((await upload.json()).data.id, 1)
  assert.deepEqual(await (await request('/file/1/download/')).bytes(), png)
  const resized = await request('/file/1/?w=2&h=2')
  const { width, height } = await sharp(Buffer.from(await resized.arrayBuffer())).metadata()
  assert.deepEqual([width, height], [2, 2])
  await request('/api/logout/', { method: 'POST', headers: { authorization } })
  server.kill('SIGTERM')
  assert.equal(await server.exited, 0)
  console.log('AOT OK', process.platform, process.arch, Bun.version, sharp.versions.sharp)
}
finally
{
  if (server && server.exitCode === null && !server.signalCode) server.kill('SIGKILL')
  if (server) await server.exited
  await rm(directory, { recursive: true, force: true })
}
