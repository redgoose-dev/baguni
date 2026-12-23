import assert from 'node:assert/strict'
import sharp from 'sharp'

const prepare = process.argv[2] === 'prepare'
const password = Bun.env.TEST_PASSWORD
const base = 'http://127.0.0.1'
async function request(path, options)
{
  const response = await fetch(base + path, options)
  assert.equal(response.status, 200, path)
  return response
}

for (let attempt = 0; ; attempt++)
{
  try
  {
    const response = await request('/')
    assert.match(await response.text(), /<html/i)
    break
  }
  catch (error)
  {
    if (attempt >= 100) throw error
    await Bun.sleep(100)
  }
}

let authorization
if (prepare)
{
  const credentials = new FormData()
  credentials.set('id', 'restart')
  credentials.set('password', password)
  const login = await request('/api/login/', { method: 'POST', body: credentials })
  authorization = (await login.json()).data.accessToken
}

for (const [index, format] of ['png', 'jpeg', 'webp'].entries())
{
  const original = await sharp({
    create: { width: 12, height: 8, channels: 3, background: 'blue' },
  }).toFormat(format).toBuffer()
  if (prepare)
  {
    const body = new FormData()
    body.set('file', new File([original], `restart.${format}`, { type: `image/${format}` }))
    body.set('mode', 'public')
    body.set('title', 'Restart')
    await request('/api/asset/', { method: 'PUT', headers: { authorization }, body })
  }

  const path = `/file/${index + 1}/`
  const download = await request(path + 'download/')
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), original)
  for (const size of prepare ? [3] : [3, 4])
  {
    const response = await request(`${path}?w=${size}&h=${size}`)
    assert.equal(response.headers.get('content-type'), 'image/webp')
    const { data, info } = await sharp(Buffer.from(await response.arrayBuffer())).raw().toBuffer({ resolveWithObject: true })
    assert.deepEqual([info.width, info.height], [size, size])
    assert.ok(data[2] > 240 && data[0] < 15)
  }
}
console.log('Docker volume OK', process.arch, process.argv[2], 'png jpeg webp')
