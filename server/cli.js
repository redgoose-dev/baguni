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
  default:
    console.error('사용법: baguni [serve|install|uninstall]')
    process.exitCode = 1
}
