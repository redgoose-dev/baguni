# BAGUNI 작업 지침

개인 이미지·파일 보관 서비스입니다. [문서 색인](docs/README.md)에서 작업에 맞는 문서를 선택하세요. 이전 대화나 특정 컴퓨터의 절대 경로는 필요하지 않습니다.

## 코드 작성 규칙

Vue·SCSS·JS를 수정하기 전에 [코드 컨벤션](docs/code-style.md)을 읽고 따릅니다.

- Vue 템플릿의 HTML 요소와 컴포넌트는 속성이 4개 이상이면 태그 이름 다음부터 속성을 한 줄에 하나씩 적습니다. 디렉티브와 이벤트도 포함합니다. 마지막 속성에 `>` 또는 `/>`를 붙입니다.
- SCSS는 한 줄에 한 선언만 작성합니다. 한 속성만 있어도 선택자와 줄을 나눕니다. Vue 내부 스타일에도 적용합니다.
- 공백 2칸을 쓰고 JS 문장 끝에는 세미콜론을 붙이지 않습니다.

## 시작과 검증

- 저장소 루트에서 `git status --short`, `bun --version`을 확인하고 기존 변경을 보존합니다. 의존성 설치가 필요하면 `bun install --frozen-lockfile`을 사용합니다.
- 회귀 검사는 `bun test tests/`입니다. 로컬 루프백 리스닝이 필요합니다. 서버·클라이언트·의존성 변경 시 `bun run build`도 확인합니다. prebuild가 기존 `dist/`를 삭제합니다.
- 문서 변경은 상대 링크와 `git diff --check`를 확인합니다. 결과를 보고할 때 실행한 검사와 미검증 범위를 구분합니다.

## 변경 시 주의

- 운영 `data/`와 `.env.local`을 테스트에 사용하거나 내용을 출력하지 않습니다. `app:install`과 `app:uninstall`은 기존 데이터를 삭제할 수 있습니다. 테스트는 `tests/fixtures/`를 참고해 import 전에 임시 DATA_PATH를 설정합니다.
- 요청별로 DB를 열고 닫지 않습니다. 연결은 `server/libs/db.js`가 공유하며 `server/main.js`의 shutdown이 요청 완료 후 정리합니다.
- API 변경 시 `server/routes/index.js`, 해당 핸들러, `client/libs/api.js`와 호출 화면을 함께 확인합니다. DB 변경 시 신규 설치용 `resource/seed.sql`과 기존 설치의 마이그레이션을 구분합니다.
- 운영은 `dist/baguni`, `dist/public/`, 운영용 node_modules를 사용합니다. 빌드 후 `bun run test:aot`로 확인합니다. [Docker 검증 방법](docs/bun-aot.md)을 참고하세요.
