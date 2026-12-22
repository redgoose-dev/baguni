/**
 * [GET] /file/:id/download/
 *
 * 파일 다운로드
 */

import ServiceError from '../../classes/ServiceError.js'
import { onRequest, onResponse, setResponse } from '../../libs/service.js'
import { getAuthorizedFile } from './access.js'

export default async (req, _ctx) => {

  let response

  // trigger request event
  await onRequest(req, _ctx)

  try
  {
    const { file, cacheControl } = getAuthorizedFile(req)

    // set file
    const _file = Bun.file(file.path, { type: file.type })

    // check exists
    if (!(await _file.exists()))
    {
      throw new ServiceError('파일이 없습니다.', { status: 404 })
    }

    // get array buffer
    const buffer = await _file.arrayBuffer()

    // set response
    response = setResponse(buffer, 200, {
      headers: {
        'Content-Type': _file.type || 'application/octet-stream',
        'Cache-Control': cacheControl,
        'Content-Disposition': `attachment; filename=${file.name}`,
        'Content-Length': String(file.size),
      },
    })
  }
  catch (_e)
  {
    response = setResponse(new ServiceError('파일을 다운로드하지 못했습니다.', {
      status: _e.status,
      text: _e.statusText || _e.message,
      url: `${req.method} ${req.url}`,
    }))
  }

  // trigger response event
  await onResponse(req, response, _ctx)

  return response

}
