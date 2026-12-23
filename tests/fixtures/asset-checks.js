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

    const filtered = await fetch(base + '/api/asset/?file_type=image/png&tags=1,2&order=id&sort=asc&size=1', { headers })
    assert.equal(filtered.status, 200)
    const { data } = await filtered.json()
    assert.equal(data.total, 2)
    assert.deepEqual(data.index.map(item => item.id), [1])
    const single = await fetch(base + '/api/asset/?tags=2&file_type=image&order=title', { headers })
    assert.equal((await single.json()).data.total, 1)
    for (const route of ['asset', 'asset/1/file-body', 'collection', 'collection/1/asset', 'token'])
    {
      for (const query of ['order=unknown', 'sort=sideways'])
      {
        const response = await fetch(`${base}/api/${route}/?${query}`, { headers })
        assert.equal(response.status, 400, route + query)
        assert.ok(await response.text())
      }
    }
    for (const query of ['tags=1,,2', 'tags=-1', 'tags=1.5', 'file_type=bad%20type'])
    {
      assert.equal((await fetch(base + '/api/asset/?' + query, { headers })).status, 400)
    }
    for (const query of ['w=0', 'w=', 'w=1.5', 'w=8193', 'h=-1', 'w=5000&h=5000',
      'w=5000', 'w=5000&h=1&t=outside', 'w=2&q=101', 'w=2&q=0', 'w=2&t=unknown'])
    {
      const response = await fetch(base + '/file/1/?' + query)
      assert.equal(response.status, 400, query)
      assert.ok(await response.text())
    }
    const concurrent = await Promise.all(Array.from({ length: 6 }, async () => {
      const response = await fetch(base + '/file/1/?w=3')
      assert.equal(response.status, 200)
      return response.bytes()
    }))
    for (const image of concurrent) assert.deepEqual(image, concurrent[0])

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
    // refresh가 유효해도 access가 만료된 로그인 행과 수동 만료 행은 기본 목록에서 제외한다.
    db.run("INSERT INTO tokens (access, refresh, expired, name, created_at) VALUES (?, 'expired', 4102444800, 'login', CURRENT_TIMESTAMP)", [expired])
    const revoked = jwt.sign({ id: 1, jti: 'revoked' }, pref._token.accessSecret, { expiresIn: 3600 })
    db.run("INSERT INTO tokens (access, refresh, expired, name, created_at) VALUES (?, 'revoked', NULL, 'old', CURRENT_TIMESTAMP)", [revoked])
    const tokens = async query => {
      const res = await fetch(base + '/api/token/?' + query, { headers })
      assert.equal(res.status, 200)
      return (await res.json()).data
    }
    const active = await tokens('size=1')
    assert.equal(active.total, 1)
    assert.equal(active.index[0].token, authorization)
    const all = await tokens('include_expired=1&size=1&page=2')
    assert.equal(all.total, 3)
    assert.equal(all.index[0].expired, null)
    assert.equal((await tokens('q=old')).total, 0)
    assert.equal((await tokens('q=old&include_expired=1')).total, 1)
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
