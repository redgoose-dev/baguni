import { test, expect } from 'bun:test'

test('상대 경로에서 썸네일 분리, 등록 실패 복구, 비공개 파일 권한을 확인한다', async () => {
  const child = Bun.spawn([process.execPath, 'tests/aot-smoke.js', '--source'], {
    stdout: 'inherit', stderr: 'inherit',
  })
  expect(await child.exited).toBe(0)
}, 30000)
