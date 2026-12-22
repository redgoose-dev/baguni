import { createHash, randomUUID } from 'node:crypto'
import { rename, rm } from 'node:fs/promises'
import sharp from 'sharp'
import ServiceError from '../../classes/ServiceError.js'
import { getQuery } from '../../libs/server.js'
import { onRequest, onResponse, setResponse } from '../../libs/service.js'
import { getAuthorizedFile } from './access.js'
import { thumbnailDirectory } from './_lib.js'

export default async (req, ctx) => {
  let response
  await onRequest(req, ctx)
  try
  {
    const { file, cacheControl } = getAuthorizedFile(req)
    const source = Bun.file(file.path)
    if (!(await source.exists())) throw new ServiceError('파일이 없습니다.', { status: 404 })

    const query = getQuery(req.url)
    const resize = file.type?.startsWith('image/') && (query.w || query.h)
    const buffer = resize ? await resizeImage(file, source, query) : await source.arrayBuffer()
    response = setResponse(buffer, 200, {
      headers: {
        'Content-Type': resize ? 'image/webp' : file.type || 'application/octet-stream',
        'Cache-Control': cacheControl,
      },
    })
  }
  catch (error)
  {
    response = setResponse(new ServiceError('파일을 열지 못했습니다.', {
      status: error.status,
      text: error.statusText || error.message,
      url: `${req.method} ${req.url}`,
    }))
  }
  await onResponse(req, response, ctx)
  return response
}

async function resizeImage(file, source, { w, h, t, q })
{
  const options = {
    width: w ? Number(w) : undefined,
    height: h ? Number(h) : undefined,
    fit: t || 'cover',
  }
  const quality = q ? Number(q) : 85
  // 원본 교체 시 업로드 경로도 바뀐다. 이전 JSON 캐시와 토큰은 읽지 않는다.
  const key = createHash('sha256')
    .update(JSON.stringify([file.id, file.path, options, quality]))
    .digest('hex')
  const path = `${thumbnailDirectory(file.id)}/${key}.webp`
  const cached = Bun.file(path)
  if (await cached.exists()) return cached.arrayBuffer()

  const image = await sharp(await source.arrayBuffer())
    .resize(options)
    .keepMetadata()
    .webp({ quality })
    .toBuffer()

  // 동시 요청은 완성된 파일만 읽는다.
  const temporary = `${path}.${randomUUID()}.tmp`
  try
  {
    await Bun.write(temporary, image)
    await rename(temporary, path)
  }
  catch (error)
  {
    await rm(temporary, { force: true }).catch(console.error)
    console.error('썸네일 캐시 저장 실패', error)
  }
  return image
}
