import assert from 'node:assert/strict'
import { Database } from 'bun:sqlite'
import { readdir } from 'node:fs/promises'
import jwt from 'jsonwebtoken'
import sharp from 'sharp'

// 전용 임시 설치에서만 사용한다. 첫 두 파일의 ID가 1, 2인 상태로 검증한다.
export async function checkAssets({ directory, base, authorization })
{
  const headers = { authorization }
  const db = new Database(`${directory}/db.sqlite`, { readwrite: true })
  const images = []
  async function snapshot()
  {
    const tables = ['asset', 'file', 'tag', 'map_asset_tag']
    const rows = tables.map(table => db.query(`SELECT COUNT(*) AS count FROM ${table}`).get().count)
    const files = await readdir(directory, { recursive: true, withFileTypes: true })
    return { rows, files: files.filter(f => f.isFile()).map(f => f.name).sort() }
  }
  async function upload(image, tags, cover = false)
  {
    const body = new FormData()
    const file = new File([image], 'upload.png', { type: 'image/png' })
    body.set('file', file)
    if (cover) body.set('cover_create', file)
    body.set('title', 'Test upload')
    body.set('mode', 'public')
    body.set('tags', tags)
    return fetch(base + '/api/asset/', { method: 'PUT', headers, body })
  }

  try
  {
    for (const background of ['red', 'blue'])
    {
      const png = await sharp({ create: { width: 8, height: 8, channels: 3, background } }).png().toBuffer()
      images.push(new Uint8Array(png))
      const uploadResponse = await upload(png, background)
      assert.equal(uploadResponse.status, 200)
      assert.equal((await uploadResponse.json()).data.id, images.length)
    }
    assert.deepEqual((await snapshot()).rows, [2, 2, 2, 2])
    for (const query of ['w=2&h=2', 'h=2&w=2&q=85&t=cover'])
    {
      for (const id of [1, 2])
      {
        const response = await fetch(`${base}/file/${id}/?${query}`)
        assert.equal(response.status, 200)
        assert.equal(response.headers.get('cache-control'), 'public, no-cache')
        assert.equal(response.headers.get('content-type'), 'image/webp')
        const image = sharp(Buffer.from(await response.arrayBuffer()))
        assert.equal((await image.metadata()).format, 'webp')
        const { data, info } = await image.raw().toBuffer({ resolveWithObject: true })
        assert.deepEqual([info.width, info.height], [2, 2])
        assert.ok(id === 1 ? data[0] > 240 && data[2] < 15 : data[2] > 240 && data[0] < 15)
      }
    }
    const cached = await readdir(`${directory}/cache`, { recursive: true })
    assert.equal(cached.filter(path => path.endsWith('.webp')).length, 2)
    assert.ok(!cached.some(path => path.endsWith('.json')))

    const before = await snapshot()
    assert.equal((await upload(images[0], 'a,b,c,d,e,f', true)).status, 400)
    assert.deepEqual(await snapshot(), before)
    db.exec(`CREATE TRIGGER fail_tag BEFORE INSERT ON tag WHEN NEW.name = 'fail'
      BEGIN SELECT RAISE(ABORT, 'test failure'); END`)
    assert.equal((await upload(images[0], 'first,fail', true)).status, 500)
    assert.deepEqual(await snapshot(), before)
    db.exec('DROP TRIGGER fail_tag')

    const paths = ['/file/1/', '/file/1/?w=2&h=2', '/file/1/download/']
    for (const path of paths)
    {
      const response = await fetch(base + path)
      assert.equal(response.status, 200)
      if (!path.includes('?')) assert.deepEqual(await response.bytes(), images[0])
    }
    const body = new FormData()
    body.set('mode', 'private')
    const patch = await fetch(base + '/api/asset/1/', { method: 'PATCH', headers, body })
    assert.equal(patch.status, 200)
    // 이전 버전의 공개 캐시가 남아 있어도 새 권한이 우선한다.
    const original = db.query('SELECT path, type FROM file WHERE id = 1').get()
    await Bun.write(`${directory}/cache/json/1.json`, JSON.stringify({ ...original, public: true }))
    const pref = await Bun.file(`${directory}/preference.json`).json()
    const expired = jwt.sign({ id: 1 }, pref._token.accessSecret, { expiresIn: -60 })
    db.run("INSERT INTO tokens (access, refresh, expired, created_at) VALUES (?, 'expired', 1, CURRENT_TIMESTAMP)", [expired])
    for (const path of paths)
    {
      assert.equal((await fetch(base + path)).status, 401)
      const response = await fetch(base + path, { headers })
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
      assert.equal((await fetch(base + path, { headers: { authorization: expired } })).status, 401)
    }
    const thumbnail = base + '/file/1/?w=2&h=2&_a=' + encodeURIComponent(authorization)
    assert.equal((await fetch(thumbnail)).status, 200)
    const logout = await fetch(base + '/api/logout/', { method: 'POST', headers })
    assert.equal(logout.status, 200)
    assert.equal((await fetch(thumbnail)).status, 401)
    for (const path of paths) assert.equal((await fetch(base + path, { headers })).status, 401)
  }
  finally
  {
    db.close()
  }
}
