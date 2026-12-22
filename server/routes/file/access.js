import ServiceError from '../../classes/ServiceError.js'
import { getItem, tables } from '../../libs/db.js'
import { checkAuthorization } from '../../libs/token.js'
import { ASSET_MODE } from '../asset/_lib.js'

// 변환 캐시와 별개로 요청마다 현재 공개 범위와 세션을 확인한다.
export function getAuthorizedFile(req)
{
  const id = Number(req.params.id)
  if (!Number.isSafeInteger(id) || id < 1)
    throw new ServiceError('ID 값이 없습니다.', { status: 404 })

  const file = getItem({
    table: tables.file,
    where: 'id = $id',
    values: { '$id': id },
  }).data
  if (!file) throw new ServiceError('파일 데이터가 없습니다.', { status: 404 })

  const asset = file.module === tables.asset && getItem({
    table: tables.asset,
    fields: [ 'mode' ],
    where: 'id = $id',
    values: { '$id': file.module_id },
  }).data
  const isPublic = asset?.mode === ASSET_MODE.PUBLIC
  if (!isPublic) checkAuthorization(req)
  // 공개 파일도 비공개 전환이 가능하므로 재사용 전에 서버에 확인한다.
  return { file, cacheControl: isPublic ? 'public, no-cache' : 'private, no-store' }
}
