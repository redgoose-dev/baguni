# 테스트 운영

테스트는 사용자가 매번 실행하기보다 다음 채팅 세션이나 에이전트가 DB·서버·의존성을 수정할 때 회귀를 확인하기 위해 저장합니다. 새 테스트와 fixture는 모두 `tests/` 안에 둡니다. `.gitignore`의 tests 제외를 해제했고 Docker 컨텍스트에는 포함하지 않습니다.

```sh
bun install --frozen-lockfile
bun test tests/
bun run build
git diff --check
```

`bun run test`도 같은 테스트를 실행합니다. 별도 테스트 프레임워크 설치 없이 Bun test를 사용합니다. `jsconfig.json`의 checkJs는 false이고 타입 검사·lint 도구는 도입되어 있지 않으므로 빌드 통과를 타입 검사 통과로 표현하지 않습니다.

## 구성과 검증 내용

| 파일 | 검증 |
| --- | --- |
| `tests/db-lifecycle.test.js` | 20개 동시 인증 읽기, 읽기 후 컬렉션 쓰기, 연결 객체 동일성, 401 오류 이후 연결 유지, 공개 이미지·다운로드·Sharp 리사이즈, 로그아웃 격리, SIGINT/SIGTERM 종료, 비동기 요청 대기 중 다른 요청 완료와 정상 종료 |
| `tests/startup.test.js` | 미설치 503 → 설치 후 첫 요청, DB 미존재 시 생성 방지, 포트 충돌 시 연결 정리, 손상 DB 초기화 실패 후 재연결 |
| `tests/client-store.test.js` | Pinia 업데이트 후 실제 인증 스토어 설정·갱신·정리 및 에셋 페이지 설정 |
| `tests/vite-config.test.js` | Bun 자동 환경 파일 로딩 없이 Vite 포트와 프록시 대상 확인 |
| `tests/asset-integrity.test.js` | 소스 서버와 상대 DATA_PATH에서 [에셋 통합 검사](../tests/fixtures/asset-checks.js) 실행. AOT 검사는 절대 경로에서 같은 시나리오 실행 |
| `tests/fixtures/` | 임시 schema·이미지 생성, 별도 프로세스의 신호·시작 경계 검증 |

실제 `resource/seed.sql`로 OS 임시 디렉토리에 DB를 만들고 테스트 전용 JWT secret·계정·PNG를 사용합니다. `DATA_PATH`는 서버 import 이전에 임시 경로로 지정하며 HTTP 서버는 127.0.0.1의 임의 포트로 엽니다. 종료 후 임시 파일을 삭제합니다. 신호 테스트와 초기화 실패는 자식 프로세스로 격리하고 타임아웃 시 정리합니다. 에셋 통합 검사는 별도 임시 경로에서만 설치 CLI를 실행하며 운영 데이터를 복사하지 않습니다.

DB 수명 테스트는 한 서버를 공유하고 마지막 테스트에서 종료하므로 해당 파일에 `.concurrent`를 적용하지 않습니다. 마지막 테스트의 지연 경로는 테스트 중 server.reload로만 등록하고 프로덕션 라우트에 추가하지 않습니다.

## 검증 기준

Bun 1.5.0과 Sharp 0.35.6 기준으로 macOS arm64에서 소스 테스트 5개 파일 12개와 전체 빌드가 통과했습니다. 빌드 후 `bun run test:aot`로 별도의 [실행 파일 통합 검사](bun-aot.md)를 실행합니다. macOS arm64, Docker Linux arm64 및 amd64(에뮬레이션)에서 설치, 로그인, 이미지 업로드·다운로드·리사이즈, 로그아웃과 종료를 확인했습니다. 브라우저 조작과 장시간 부하는 별도 검증 대상입니다.

## 실패 진단

- `127.0.0.1:0`에서 listen이 EPERM으로 실패하면 실행 환경의 로컬 소켓 권한을 확인합니다. 이번 검증에서는 리스닝이 허용된 환경에서 같은 테스트가 통과했습니다.
- 시작 실패 테스트는 의도적으로 포트 충돌이나 손상된 DB를 만듭니다. 개별 로그와 최종 테스트 결과를 함께 봅니다.
- 페이지 탐색을 수정했다면 여러 페이지 묶음이 있는 목록에서 이전·다음 묶음의 도착 페이지와 양 끝 버튼 상태를 브라우저로 확인합니다. 스토어 테스트는 이 UI를 다루지 않습니다.
