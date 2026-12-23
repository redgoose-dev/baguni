// 서버와 관리 명령이 하나의 AOT 런타임을 공유한다.
switch (process.argv[2])
{
  case undefined:
  case 'serve':
    await import('./main.js')
    break
  case 'install':
    await import('../resource/install.js')
    break
  case 'uninstall':
    await import('../resource/uninstall.js')
    break
  case 'healthcheck':
  {
    const { HOST, PORT } = Bun.env
    const host = HOST === '0.0.0.0' || !HOST ? '127.0.0.1' : HOST === '::' ? '[::1]' : HOST
    const address = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host
    try
    {
      const response = await fetch(`http://${address}:${PORT || 80}/healthz`, {
        redirect: 'error',
        signal: AbortSignal.timeout(3000),
      })
      if (response.status !== 204) process.exitCode = 1
    }
    catch
    {
      process.exitCode = 1
    }
    break
  }
  default:
    console.error('사용법: baguni [serve|install|uninstall|healthcheck]')
    process.exitCode = 1
}
