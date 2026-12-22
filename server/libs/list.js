import ServiceError from '../classes/ServiceError.js'

const columns = {
  asset: ['id', 'title', 'created_at', 'updated_at'],
  collection: ['id', 'title', 'created_at'],
  file: ['id', 'name', 'size', 'type', 'created_at'],
  tokens: ['id', 'name', 'expired', 'created_at'],
}

export function listOrder(table, order = 'id', sort = 'desc')
{
  if (!columns[table]?.includes(order) || !['asc', 'desc'].includes(sort))
    throw new ServiceError('정렬 기준이 올바르지 않습니다.', { status: 400 })
  return { order, sort }
}

export function fileTypePattern(type)
{
  if (!/^[a-z0-9][a-z0-9.+-]*(\/[a-z0-9][a-z0-9.+-]*)?$/i.test(type))
    throw new ServiceError('파일 형식이 올바르지 않습니다.', { status: 400 })
  return `%${type}%`
}

export function tagParams(tags, values)
{
  const ids = tags.split(',')
  if (ids.some(id => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))))
    throw new ServiceError('태그 ID가 올바르지 않습니다.', { status: 400 })
  return ids.map((id, index) => {
    const key = `$tag${index}`
    values[key] = Number(id)
    return key
  }).join(', ')
}
