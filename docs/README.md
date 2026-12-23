# BAGUNI 개발 문서

먼저 [에이전트 작업 지침](../AGENTS.md)을 확인하세요. 앱 버전은 [package.json](../package.json), 설치할 의존성 버전은 [bun.lock](../bun.lock), 로컬 런타임은 `bun --version`에서 확인합니다.

| 작업 | 먼저 읽을 문서 |
| --- | --- |
| Vue·SCSS·JS 작성 및 리뷰 | [코드 컨벤션](code-style.md) |
| 화면, API, 인증, 파일 처리 추적 | [구조와 데이터 흐름](architecture.md) |
| 최초 설치, 개발 포트, Docker, 백업 | [개발·운영](development.md) |
| 패스키 등록, 인증 및 운영 도메인 설정 | [패스키](passkeys.md) |
| 회귀 테스트 실행과 실패 진단 | [테스트](testing.md) |
| DB 연결 수명, 기존 문제와 후속 과제 | [유지보수](maintenance.md) |
| Bun 1.5 실행 파일과 Docker 검증 | [AOT 운영](bun-aot.md) |

개발 서버는 Bun으로 소스를 실행하고 운영 서버는 AOT 실행 파일을 사용합니다.
