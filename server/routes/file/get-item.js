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
    const resize = file.type?.startsWith('image/') && (query.w !== undefined || query.h !== undefined)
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

const pending = new Map()
const maxDimension = 8192
const maxPixels = 16_777_216

function invalidResize()
{
  throw new ServiceError('이미지 변환 옵션이 올바르지 않습니다.', { status: 400 })
}

function positiveInteger(value, max)
{
  if (value === undefined) return undefined
  if (!/^[1-9]\d*$/.test(value) || Number(value) > max) invalidResize()
  return Number(value)
}

function checkSize(width, height)
{
  if (width > maxDimension || height > maxDimension || width * height > maxPixels) invalidResize()
}

export function resizeImage(file, source, { w, h, t = 'cover', q })
{
  const width = positiveInteger(w, maxDimension)
  const height = positiveInteger(h, maxDimension)
  if (!['cover', 'contain', 'fill', 'inside', 'outside'].includes(t)) invalidResize()
  if (width && height) checkSize(width, height)
  const options = { width, height, fit: t }
  const quality = positiveInteger(q, 100) ?? 85
  // 원본 교체 시 업로드 경로도 바뀐다. 이전 JSON 캐시와 토큰은 읽지 않는다.
  const key = createHash('sha256')
    .update(JSON.stringify([file.id, file.path, options, quality]))
    .digest('hex')
  const path = `${thumbnailDirectory(file.id)}/${key}.webp`
  if (!pending.has(path))
  {
    const task = getThumbnail(path, source, options, quality).finally(() => pending.delete(path))
    pending.set(path, task)
  }
  return pending.get(path)
}

async function getThumbnail(path, source, options, quality)
{
  const cached = Bun.file(path)
  if (await cached.exists()) return cached.arrayBuffer()

  const input = sharp(await source.arrayBuffer())
  // 한쪽 길이만 지정하거나 outside를 쓰면 실제 결과가 요청 크기를 넘을 수 있다.
  if (!options.width || !options.height || options.fit === 'outside')
  {
    const { width, height } = await input.metadata()
    const scale = Math.max((options.width || 0) / width, (options.height || 0) / height)
    checkSize(Math.ceil(width * scale), Math.ceil(height * scale))
  }
  const image = await input.resize(options)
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
