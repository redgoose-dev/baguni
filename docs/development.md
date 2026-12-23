# 개발·운영

## 설치와 실행

로컬과 Docker의 기준 버전은 Bun 1.5.0입니다. [AOT 운영과 검증](bun-aot.md)을 참고하세요.

```sh
bun install --frozen-lockfile
# 새 데이터 디렉토리에 최초 설치할 때만 실행 (관리자 정보 입력)
bun run app:install
bun run dev
```

`app:install`은 DB·관리자·JWT secret을 만들고 기존 데이터가 있으면 삭제 여부를 물을 수 있습니다. 이미 설치된 환경에서 무심코 다시 실행하지 않습니다. `app:uninstall`은 데이터 삭제 도구입니다.

| 명령 | 역할 |
| --- | --- |
| `bun run dev` | NODE_ENV=development로 Bun 서버와 Vite 동시 실행 |
| `bun run dev:server` | 서버만 실행합니다. 개발 모드가 필요하면 NODE_ENV를 직접 지정 |
| `bun run build` | dist 삭제 → 서버 AOT 컴파일 → 클라이언트 번들 |
| `bun run preview` | dist/baguni로 실제 서버 실행 |
| `bun test tests/` 또는 `bun run test` | 운영 데이터 없이 회귀 테스트 |

개발 프론트는 VITE_PORT에서 열고 `/api`, `/file`은 Bun 서버로 프록시합니다. 운영은 Bun 서버가 `dist/public`을 직접 제공합니다. Sharp와 @simplewebauthn/server는 외부 의존성으로 유지합니다. 빌드 후 `bun run test:aot`로 실행 파일을 검사합니다.

## 환경과 설정

기본값은 루트 `.env`, 로컬 덮어쓰기는 `.env.local`입니다. 실제 secret이나 운영 설정 내용은 문서·테스트에 복사하지 않습니다.

| 변수 | 용도 / 저장소 기본값 |
| --- | --- |
| `HOST` | 바인딩 주소 / 0.0.0.0 |
| `PORT` | Bun HTTP 포트 / 80 |
| `VITE_PORT` | 개발 프론트 포트 / 81 |
| `DATA_PATH` | DB·설정·업로드 루트 / ./data |
| `URL_PATH` | 서비스 공개 URL / http://localhost |
| `PASSKEY_ORIGIN` | [패스키 인증 주소](passkeys.md) / 기본 URL_PATH의 origin |
| `COOKIE_PREFIX`, `COOKIE_DOMAIN`, `COOKIE_PATH` | 쿠키 이름·범위 / baguni, localhost, / |
| `COOKIE_HTTPONLY` | HttpOnly 문자열 설정 / true |
| `NODE_ENV` | development이면 개발 로그·동작 사용 |
| `TZ` | 시간대 / Asia/Seoul |
| `USE_BUILD` | 서버 빌드 시 주입 |

`.env`의 `BASE_PATH`는 현재 서버·클라이언트 소스에서 사용처가 확인되지 않았습니다. 개발에서는 3000/5173 같은 비특권 포트를 `.env.local`에 지정할 수 있습니다. `preference.json`에는 페이지 크기, 업로드 제한, 썸네일 크기, 캐시 수명과 `_token` 비밀키가 들어갑니다. `_token`은 공개 출력에서 제외됩니다.

## 배포와 백업

Dockerfile은 oven/bun으로 빌드하고 Distroless CC Debian 13에 운영 의존성, dist/baguni, dist/public, .env를 배치합니다. 컨테이너에 셸이나 별도 Bun CLI가 없습니다. 빈 볼륨의 최초 설치는 `docker exec -it baguni /app/dist/baguni install`로 진행합니다. `tests/`, `docs/`는 빌드 컨텍스트에서 제외합니다. 컨테이너의 `/app/data`, `/app/.env.local`을 지속 저장하고 실제 서비스 도메인과 쿠키 도메인을 맞춥니다. 이미지 갱신 시 대상 아키텍처별로 네이티브 Sharp 호환성을 확인합니다.

연결을 유지하므로 실행 중 DB 파일을 교체·삭제하지 않습니다. 서버를 SIGTERM으로 정상 종료하고 DB·preference·업로드를 함께 백업·복원합니다. WAL 사용 중 실행 상태의 db.sqlite만 복사하면 최신 쓰기를 빠뜨릴 수 있으므로 온라인 백업은 SQLite 백업 방법을 별도 사용합니다. 강제 종료와 장시간 업로드가 겹치지 않도록 배포 종료 유예 시간을 설정합니다.

## 의존성 변경

현재 버전 범위는 [package.json](../package.json), 실제 해석 결과는 [bun.lock](../bun.lock)을 기준으로 합니다. 갱신 시 두 파일의 차이를 확인하고 Sharp 이미지 처리, Pinia 인증 상태, Vite 빌드를 검증합니다.

## 2026-10-23 개발 서버 포트 오류 수정

`bun run dev`에서 `No available ports found between NaN and 65535`가 발생했습니다. Vite 설정 평가 시 `Bun.env.VITE_PORT`가 없으면 `Number(undefined)`가 NaN이 되고 API 프록시 PORT도 undefined가 됩니다. Bun 자동 환경 파일 로딩을 끈 실행으로 재현했습니다.

`vite.config.js`에서 Vite의 `loadEnv(mode, 프로젝트 루트, '')`로 환경 파일을 명시적으로 읽습니다. 실행 프로세스의 환경변수가 파일보다 우선하며, 이 객체를 클라이언트 define에 전달하지 않습니다. `Number(env.VITE_PORT || 81)`와 `Number(env.PORT || 80)`으로 숫자로 변환하며, 미설정·빈 값에는 각각 81과 80을 사용합니다. 별도의 포트 검증 함수는 두지 않습니다.

[Vite 환경변수 설정 문서](https://vite.dev/config/#using-environment-variables-in-config)에 따른 수정입니다. 임시 DATA_PATH와 별도 로컬 포트로 실제 `bun run dev`를 실행해 프론트 HTTP 200과 API 프록시의 미설치 HTTP 503 응답을 확인했고 서버를 종료했습니다. production 빌드도 통과했습니다.
