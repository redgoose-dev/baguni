# Bun 1.5 AOT 운영과 검증

[package.json](../package.json)의 `build:server`가 [명령 진입점](../server/cli.js)을 통해 서버와 설치·삭제 도구를 대상 OS와 CPU용 실행 파일 하나로 컴파일합니다. Bun 1.5.0 CLI에서 `--aot`는 실험 기능으로 표시됩니다. 의존성은 안정 버전을 사용합니다. 개발 서버는 소스를 직접 실행합니다.

## 실행 구성

- `bun run build`는 기존 dist를 비우고 서버와 Vite 화면을 만듭니다. `bun run build:server`만 실행하면 화면은 갱신되지 않습니다.
- 프로젝트 루트에서 `bun run preview` 또는 `./dist/baguni`로 실행합니다. `--compile-autoload-dotenv`로 기존 환경 파일을 읽고 빌드 시 `Bun.env.USE_BUILD=true`를 주입합니다.
- `--external sharp`, `--external @simplewebauthn/server`, `--aot-allow-code-from-disk`로 Sharp와 플랫폼별 네이티브 모듈, WebAuthn 서버 라이브러리를 런타임에 불러옵니다. 실행 파일과 함께 대상 플랫폼에서 설치한 운영용 node_modules와 dist/public을 배치하세요. 애플리케이션 코드 경로는 업로드 디렉터리와 분리합니다.
- [Dockerfile](../Dockerfile)은 Bun 1.5.0으로 빌드합니다. 배포 단계는 다중 아키텍처 다이제스트로 고정한 Distroless CC Debian 13을 사용합니다. glibc와 C++ 런타임을 포함해 Sharp와 libvips를 로드합니다. 다른 플랫폼에서 만든 dist 또는 node_modules를 복사하지 않습니다.
- 배포 이미지에는 별도의 Bun CLI와 셸이 없습니다. Docker의 기본 진입점은 `/app/dist/baguni`, 기본 인자는 `serve`입니다. 이전에 Compose에서 `command: bun run preview`를 지정했다면 해당 설정을 제거하세요.

## 설치와 관리

`./dist/baguni install`은 내장한 seed.sql과 preference.json으로 DB와 설정을 생성합니다. 두 파일을 변경하면 실행 파일을 다시 빌드합니다. 기존 설치는 서버를 시작할 때 자동으로 호환 스키마를 적용합니다. 소스 개발 시 `bun run app:install`도 계속 사용할 수 있습니다.

- 빈 Docker 볼륨에서 최초 설치할 때만 `docker exec -it baguni /app/dist/baguni install`을 실행합니다.
- `./dist/baguni uninstall`은 확인 후 DATA_PATH를 삭제합니다. 서버를 중지하고 백업을 확인하세요. 실행 중인 서버에 연결된 데이터 디렉터리에는 사용하지 않습니다.

## 이미지 크기 비교

기존 1.5.0 빌드(커밋 `7fcadc8`)와 경량 배포 이미지를 같은 Docker Desktop에서 비교했습니다. 디스크 사용량은 `docker image inspect`의 Size를 십진 MB로 환산하고, 압축 콘텐츠 크기는 `docker image ls --tree`의 CONTENT SIZE를 사용했습니다. 데이터 볼륨, 빌드 캐시와 테스트 전용 이미지는 제외했습니다. 공유 레이어 때문에 실제로 확보되는 로컬 공간은 다를 수 있습니다.

| 대상 | 디스크 사용량 전 → 후 | 감소율 | 압축 콘텐츠 전 → 후 |
| --- | --- | --- | --- |
| linux/arm64 | 631.2 → 223.9 MB | 64.5% | 192 → 65.4 MB |
| linux/amd64 | 632.7 → 218.4 MB | 65.5% | 193 → 65.5 MB |

## 검증

```sh
bun install --frozen-lockfile
bun test tests/
bun run build
bun run test:aot
```

[통합 검사](../tests/aot-smoke.js)는 임시 데이터 경로에 설치 CLI로 계정을 만든 뒤 AOT 서버를 루프백 임의 포트에서 시작합니다. HTML, 로그인, PNG 업로드, 다운로드 바이트 일치, 8×8에서 2×2로 리사이즈, 로그아웃, SIGTERM 종료 코드를 확인하고 임시 데이터를 정리합니다. [에셋 통합 검사](../tests/fixtures/asset-checks.js)는 서로 다른 두 색상의 픽셀과 MIME, 태그 한도 초과 및 DB 트리거로 유도한 중간 실패의 롤백, 공개 범위 변경·만료·로그아웃 이후 접근 거부도 확인합니다.

`bun run test:docker`는 [Docker 검사 스크립트](../tests/docker-restart.sh)로 Linux arm64와 amd64의 배포 이미지와 검사 전용 이미지를 각각 빌드합니다. `test` 단계만 별도 Bun CLI를 포함합니다. 테스트 코드는 읽기 전용으로 마운트합니다.

1. 검사 전용 이미지에서 AOT 설치, 삭제 취소와 실행, HTTP 통합 검사를 진행합니다.
2. 외부 네트워크가 차단된 배포 컨테이너를 시작하고 임시 볼륨에 AOT 명령으로 설치합니다. 별도 검사 컨테이너가 같은 네트워크 공간에서 루프백으로 접속합니다.
3. PNG·JPEG·WebP를 업로드하고 재시작 전후에 원본 바이트, WebP 응답, 픽셀 색상과 크기를 확인합니다. 재시작 후에는 새 크기도 요청합니다.
4. 테스트 컨테이너와 임시 볼륨을 정리합니다. 로컬에는 아키텍처별로 배포 이미지 `baguni:restart-*`와 검사 이미지 `baguni:tests-*`가 남습니다. 릴리스에는 기본 빌드 대상인 `release`를 사용합니다.

배포 전 기존 이미지 태그와 데이터를 보관합니다. 문제가 생기면 서버를 정상 종료한 뒤 이전 이미지로 복귀합니다. [백업 절차](development.md)를 참고하세요.

## 상태 확인과 배포

- 실행 중인 컨테이너에서 `/app/dist/baguni healthcheck`를 실행하면 서버의 `GET /healthz`가 SQLite의 asset 테이블을 조회합니다. 성공하면 HTTP 204와 종료 코드 0을 반환합니다. 설치 전이나 DB 조회 실패 시 HTTP 503을 반환하며 연결 실패와 시간 초과를 포함한 검사 실패 시 종료 코드는 1입니다.
- Docker는 시작 유예 15초, 검사 간격 30초, 제한 시간 5초, 연속 실패 3회 기준으로 상태를 표시합니다. 최초 설치 전에는 unhealthy가 될 수 있고 설치 후 다음 검사에서 회복됩니다.
- `./cmd.sh publish`는 버전 태그를 먼저 발행하고 해당 다이제스트의 Linux amd64와 arm64 매니페스트를 확인한 뒤 latest를 갱신합니다. 로컬 발행 기록과 같은 버전은 거부합니다. 이 기록은 로컬에만 있으므로 다른 빌드 환경에서는 기존 원격 태그도 확인하세요. 이미지 삭제와 정리는 자동으로 실행하지 않습니다.
