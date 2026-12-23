# Bun 1.5 AOT 운영과 검증

[package.json](../package.json)의 `build:server`가 서버를 대상 OS와 CPU용 실행 파일로 컴파일합니다. Bun 1.5.0 CLI에서 `--aot`는 실험 기능으로 표시됩니다. 의존성은 안정 버전을 사용합니다. 개발 서버는 소스를 직접 실행합니다.

## 실행 구성

- `bun run build`는 기존 dist를 비우고 서버와 Vite 화면을 만듭니다. `bun run build:server`만 실행하면 화면은 갱신되지 않습니다.
- 프로젝트 루트에서 `bun run preview` 또는 `./dist/baguni`로 실행합니다. `--compile-autoload-dotenv`로 기존 환경 파일을 읽고 빌드 시 `Bun.env.USE_BUILD=true`를 주입합니다.
- `--external sharp`, `--external @simplewebauthn/server`, `--aot-allow-code-from-disk`로 Sharp와 플랫폼별 네이티브 모듈, WebAuthn 서버 라이브러리를 런타임에 불러옵니다. 실행 파일과 함께 대상 플랫폼에서 설치한 운영용 node_modules와 dist/public을 배치하세요. 애플리케이션 코드 경로는 업로드 디렉터리와 분리합니다.
- [Dockerfile](../Dockerfile)은 빌드와 운영 의존성을 별도 단계에서 같은 잠금 파일로 설치합니다. 기본 이미지는 Debian 계열 `oven/bun:1.5.0`입니다. 설치 도구를 위해 Bun과 resource를 유지하며 서버는 실행 파일을 직접 시작합니다. 다른 아키텍처에서 만든 dist를 복사하지 않습니다.

## 검증

```sh
bun install --frozen-lockfile
bun test tests/
bun run build
bun run test:aot
```

[통합 검사](../tests/aot-smoke.js)는 임시 데이터 경로에 설치 CLI로 계정을 만든 뒤 AOT 서버를 루프백 임의 포트에서 시작합니다. HTML, 로그인, PNG 업로드, 다운로드 바이트 일치, 8×8에서 2×2로 리사이즈, 로그아웃, SIGTERM 종료 코드를 확인하고 임시 데이터를 정리합니다. [에셋 통합 검사](../tests/fixtures/asset-checks.js)는 서로 다른 두 색상의 픽셀과 MIME, 태그 한도 초과 및 DB 트리거로 유도한 중간 실패의 롤백, 공개 범위 변경·만료·로그아웃 이후 접근 거부도 확인합니다.

`bun run test:docker`는 [Docker 검사 스크립트](../tests/docker-restart.sh)로 Linux arm64와 amd64 이미지를 각각 빌드하고 위 통합 검사를 실행합니다. 이어서 네트워크가 격리된 컨테이너를 기본 명령으로 시작하고 임시 볼륨을 `/app/data`에 연결합니다. 컨테이너 안에서 설치와 업로드를 진행하고 재시작 전후에 다운로드 바이트, WebP 형식, 픽셀 색상과 크기를 확인합니다. 재시작 후에는 새 크기도 요청합니다. 종료 시 테스트 컨테이너와 볼륨을 정리하고 로컬 이미지 두 개를 남깁니다.

Docker 이미지는 테스트를 포함하지 않습니다. 아래 명령은 테스트 폴더만 읽기 전용으로 연결합니다. 배포 대상별로 `arch`를 arm64 또는 amd64로 지정하세요.

```sh
arch=arm64
docker build --platform "linux/$arch" -t "baguni:test-$arch" .
docker run --rm --platform "linux/$arch" --network none \
  -v "$PWD/tests:/app/tests:ro" "baguni:test-$arch" bun run test:aot
```

배포 전 기존 이미지 태그와 데이터를 보관합니다. 문제가 생기면 서버를 정상 종료한 뒤 이전 이미지로 복귀합니다. [백업 절차](development.md)를 참고하세요.
