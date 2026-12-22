/**
 * [PUT] /asset/
 *
 * Create asset
 * issue: https://github.com/redgoose-dev/baguni/issues/5
 */

import ServiceError from '@/classes/ServiceError.js'
import { pref } from '@/classes/Preference.js'
import { onRequest, onResponse, setResponse, getFormData } from '@/libs/service.js'
import { db, tables, addItem } from '@/libs/db.js'
import { checkAuthorization } from '@/libs/token.js'
import { parseJSON } from '@/libs/objects.js'
import { fileTypes, allowFileType } from '@/libs/assets.js'
import { checkAssetMode } from './_lib.js'
import { checkFile, getImageSize, insertFileData, fileUpload, removeJunkFiles } from '../file/_lib.js'
import { addTagData } from '../tag/_lib.js'

export default async (req, _ctx) => {

  let response
  let uploadedFiles = {}

  // trigger request event
  await onRequest(req, _ctx)

  try
  {
    // get body
    let { file, cover_origin, cover_create, title, description, json, tags, mode } = await getFormData(req)

    // check auth
    checkAuthorization(req)
    const tagList = tags ? tags.split(',') : []
    if (tagList.length > pref.asset.limitTagCount)
    {
      throw new ServiceError(`태그는 ${pref.asset.limitTagCount}개까지 등록할 수 있습니다.`, { status: 400 })
    }

    // set title
    if (title) title = title.trim()

    // set json
    json = parseJSON(json) || {}
    json = JSON.stringify(json)

    // set mode
    mode = checkAssetMode(mode)

    // upload files
    if (file)
    {
      if (!checkFile(file))
      {
        throw new ServiceError(`'file' 잘못된 파일 형식입니다.`, { status: 400 })
      }
      uploadedFiles.file = await fileUpload(fileTypes.main, file, {
        limitSize: pref.file.limit.main,
        allowType: allowFileType.image,
      })
    }
    if (cover_origin)
    {
      if (!checkFile(cover_origin))
      {
        throw new ServiceError(`'cover_origin' 잘못된 파일 형식입니다.`, { status: 400 })
      }
      uploadedFiles.coverOrigin = await fileUpload(fileTypes.coverOrigin, cover_origin, {
        limitSize: pref.file.limit.cover,
        allowType: allowFileType.image,
      })
    }
    if (cover_create)
    {
      if (!checkFile(cover_create))
      {
        throw new ServiceError(`'cover_create' 잘못된 파일 형식입니다.`, { status: 400 })
      }
      uploadedFiles.coverCreate = await fileUpload(fileTypes.coverCreate, cover_create, {
        limitSize: pref.file.limit.cover,
        allowType: allowFileType.image,
      })
    }

    const files = []
    for (const [key, file] of Object.entries(uploadedFiles))
    {
      const mode = key === 'file' ? fileTypes.main : fileTypes[key]
      const meta = await getImageSize(file.path, file.mime)
      files.push({ file, mode, meta })
    }

    const assetId = db.transaction(() => {
      const id = addItem({
        table: tables.asset,
        values: [
          title && { key: 'title', value: title },
          description && { key: 'description', value: description },
          { key: 'type', value: uploadedFiles.file?.mime || null },
          { key: 'json', value: json },
          { key: 'mode', value: mode },
          { key: 'created_at', valueName: 'CURRENT_TIMESTAMP' },
          { key: 'updated_at', valueName: 'CURRENT_TIMESTAMP' },
        ].filter(Boolean),
      }).data
      for (const { file, mode, meta } of files)
      {
        insertFileData({ file, module: tables.asset, module_id: id, mode }, meta)
      }
      for (const tag of tagList) addTagData(tag, id)
      return id
    })()
    uploadedFiles = {}

    // set response
    response = setResponse({
      message: '에셋을 만들었습니다.',
      data: {
        id: assetId,
      },
    })
  }
  catch (_e)
  {
    // remove junk files
    await removeJunkFiles(uploadedFiles)
    // set response
    response = setResponse(new ServiceError('에셋을 추가하지 못했습니다.', {
      status: _e.status,
      text: _e.statusText || _e.message,
      url: `${req.method} ${req.url}`,
    }))
  }

  // trigger response event
  await onResponse(req, response, _ctx)

  return response

}
