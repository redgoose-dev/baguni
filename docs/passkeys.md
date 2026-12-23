# 패스키 로그인

비밀번호 로그인과 패스키 로그인 중 하나를 선택합니다. 패스키를 등록해도 기존 비밀번호는 유지됩니다. 패스키 관리에는 현재 비밀번호가 필요합니다.

## 등록과 삭제

1. 로그인 화면에서 **비밀번호로 로그인**을 눌러 입력 폼을 엽니다. 기존 계정으로 로그인하고 프로필 메뉴에서 **계정**을 엽니다. 비밀번호 목록 아래 **패스키 추가**를 선택합니다.
2. 기기를 구별할 이름과 현재 비밀번호를 입력하고 **패스키 등록**을 누릅니다. 기기에서 사용자 확인을 마친 뒤 목록에 이름이 나타나는지 확인합니다.
3. 로그아웃한 다음 **패스키로 로그인**을 누릅니다. 아이디를 입력할 필요가 없습니다. 비밀번호 입력 폼에서도 아래쪽 **패스키로 로그인**을 눌러 바로 인증할 수 있습니다.
4. 더 이상 사용할 수 없는 패스키는 목록에서 삭제합니다. 삭제하면 해당 키로 새로 로그인할 수 없습니다. 기기나 암호 관리자에 있는 항목은 별도로 정리하세요. 분실 기기의 기존 세션은 토큰 관리 화면에서도 확인하세요.

## 배포 설정

서버에 브라우저가 실제로 접속하는 주소를 설정합니다. 예를 들어 외부 HTTPS 요청을 리버스 프록시가 컨테이너의 HTTP 80번 포트로 전달한다면 다음처럼 지정합니다.

```dotenv
URL_PATH=https://keep.example.com
COOKIE_DOMAIN=keep.example.com
```

- 기본값은 URL_PATH의 origin입니다. 별도로 설정하려면 `PASSKEY_ORIGIN=https://keep.example.com`처럼 지정합니다. 비표준 포트도 포함합니다. 신뢰할 도메인은 요청의 Host 헤더에서 추론하지 않습니다.
- HTTPS 또는 개발용 HTTP localhost에서 사용합니다. 개발 모드의 localhost는 PASSKEY_ORIGIN이 없으면 VITE_PORT를 사용합니다. Docker를 로컬 3000번 포트에 연결한 경우 `PASSKEY_ORIGIN=http://localhost:3000`으로 지정합니다.
- RP ID는 설정한 호스트 이름입니다. 도메인을 변경하면 이전 호스트의 패스키를 새 호스트에서 사용할 수 없습니다. 비밀번호 로그인 수단을 유지하세요.
- 지원되지 않는 브라우저나 주소가 맞지 않는 환경에서는 비밀번호 로그인이 유지됩니다. 계정 화면의 안내와 개발자 도구에서 `/api/passkey/status/`의 origin을 확인합니다.
- 서버 프로세스는 120초 동안 최대 1,024개의 진행 중 요청을 메모리에 보관합니다. 재시작하면 진행 중인 요청만 다시 시작해야 합니다. 여러 서버를 사용하는 경우 옵션 요청과 검증 요청이 같은 프로세스로 전달되도록 구성합니다.

## 저장 및 인증 흐름

신규 설치는 [seed.sql](../resource/seed.sql) 전체를 적용합니다. 기존 DB에 연결하면 같은 파일의 `-- BEGIN passkey`와 `-- END passkey` 사이에 있는 테이블·인덱스·트리거만 트랜잭션으로 추가합니다. 두 주석은 기존 설치용 구간을 지정하므로 유지합니다. 기존 설치는 [데이터 백업](development.md) 후 새 서버를 시작하면 됩니다. 수동 설치나 seed 재실행은 필요하지 않습니다. 계정을 삭제하면 트리거가 연결된 패스키도 제거합니다.

[서버 핸들러](../server/routes/auth/passkey.js)는 브라우저의 HttpOnly 쿠키에 임의 식별자를 저장하고, 일회용 challenge를 검증 전에 소비합니다. 등록 요청은 로그인 계정과 액세스 토큰에도 연결됩니다. 사용자 확인을 요구하고, 기기에서 계정을 선택할 수 있는 패스키를 등록합니다. DB는 공개 키, credential ID, 계정별 임의 사용자 식별자, 카운터와 표시 정보를 저장합니다. 개인 키와 생체 정보는 서버로 보내지 않습니다.

[브라우저 코드](../client/libs/passkey.js)는 SimpleWebAuthn을 사용합니다. 인증 성공 후 [세션 발급](../server/routes/auth/session.js)은 비밀번호 로그인과 동일합니다. 구현 참고 자료는 [SimpleWebAuthn 패스키 가이드](https://simplewebauthn.dev/docs/advanced/passkeys), [서버 검증 가이드](https://simplewebauthn.dev/docs/packages/server), [MDN WebAuthn](https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API)입니다.

## 브라우저 회귀 검사

Node.js와 Bun이 있는 개발 환경에서 아래 명령을 사용합니다. Chromium이 없을 때만 브라우저 설치 명령을 실행합니다.

```sh
bun install --frozen-lockfile
bunx playwright-core install chromium --only-shell
bun run build
bun run test:passkey
```

[검사 코드](../tests/passkey-browser.mjs)는 임시 DB와 Chromium 가상 인증기를 사용합니다. 등록 전 비밀번호 확인, 계정 간 분리, 쿠키 없이 패스키 로그인, 응답 재사용 거부, 삭제 후 로그인 거부를 확인합니다. Docker에서는 먼저 `bun run test:docker`로 검사 이미지를 만들고 `bun run test:passkey arm64`와 `bun run test:passkey amd64`를 실행합니다. 실기기 검증은 배포할 HTTPS 주소에서 별도로 진행합니다.
