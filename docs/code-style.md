# Vue · SCSS · JavaScript 작성 규칙

새 코드와 수정하는 코드에 적용합니다. 아래 두 줄바꿈 규칙을 먼저 확인하고, 그 밖의 세부 표기는 같은 디렉터리의 기존 코드와 맞춥니다.

- **Vue 태그의 속성이 4개 이상이면 태그 이름 다음부터 속성을 한 줄에 하나씩 작성합니다.**
- **SCSS는 선언마다 줄을 바꿉니다.** 선언이 하나뿐이어도 선택자와 같은 줄에 쓰지 않습니다.

## 공통

- [EditorConfig](../.editorconfig)에 따라 UTF-8, LF, 공백 2칸을 사용합니다. 코드 줄 끝의 공백을 제거하고 파일 끝에 개행을 둡니다.
- 컴포넌트 파일 이름은 `button-basic.vue`처럼 소문자와 하이픈을 사용합니다. 디렉터리의 진입 파일은 주로 `index.vue` 또는 `index.js`입니다.
- 기능 수정과 무관한 파일 전체를 자동 포맷하지 않습니다. 저장 시 IDE가 태그 닫는 위치나 중괄호, 세미콜론을 바꾸지 않았는지 diff를 확인합니다.

## Vue

[로그인 화면](../client/pages/auth/login.vue)과 [에셋 필터](../client/pages/asset/components/filter.vue)를 참고합니다.

- 단일 파일 컴포넌트는 `<template>`, `<script setup>`, `<style>` 순으로 배치하고 블록 사이를 한 줄 비웁니다. 각 블록의 첫 단계는 들여쓰지 않습니다.
- HTML 요소와 Vue 컴포넌트에 같은 속성 규칙을 적용합니다. 일반 속성, 값이 없는 불리언 속성, `ref`, `v-if`, `v-for`, `v-model`, `:key`, `@click`, `#default` 등을 각각 하나로 셉니다. 바인딩 안의 객체 키나 배열 원소는 따로 세지 않습니다.
- 속성 1~3개는 짧으면 한 줄에 씁니다. 표현식이 길면 3개 이하도 줄을 나눌 수 있습니다. 여러 줄일 때 속성은 태그보다 2칸 들여쓰고 마지막 속성에 `>` 또는 `/>`를 붙입니다. 닫는 기호만 새 줄에 두지 않습니다.
- 속성값에는 큰따옴표를 쓰고 바인딩과 이벤트는 `:`, `@` 축약형을 씁니다. 컴포넌트는 PascalCase로 사용하며 내용이 없으면 `<Icon name="plus"/>`처럼 닫습니다. 보간은 `{{item.name}}`처럼 작성합니다.
- `<script setup>`에서는 Vue와 외부 모듈, 프로젝트 스토어·유틸리티, UI 컴포넌트 순으로 가져오는 패턴이 많습니다. 상태와 계산값, 생명주기와 감시, 이벤트 처리 함수를 역할에 따라 모읍니다.

```vue
<template>
<div class="actions">
  <Button
    type="button"
    color="key-1"
    :disabled="busy"
    @click="onSave">
    저장
  </Button>
  <InputText
    v-model="name"
    placeholder="이름"
    required
    :disabled="busy"/>
</div>
</template>
```

## SCSS

[계정 목록](../client/pages/account/index.scss)과 [패스키 섹션](../client/pages/account/components/passkeys.scss)을 참고합니다.

- 별도 `.scss` 파일과 Vue 내부의 `<style lang="scss" scoped>`에 같은 규칙을 적용합니다. 스타일이 길어지면 컴포넌트와 같은 이름의 파일로 분리하고 `<style src="./passkeys.scss" lang="scss" scoped></style>`처럼 연결합니다.
- 선택자 뒤에 공백과 여는 중괄호를 두고 선언은 다음 줄부터 2칸 들여씁니다. 속성명 뒤에 콜론과 공백을 넣고 마지막 선언까지 세미콜론을 붙입니다. 닫는 중괄호는 선택자와 같은 깊이에 둡니다.
- CSS 사용자 정의 속성, 가상 클래스와 중첩 선택자, 미디어 쿼리와 키프레임에도 같은 줄바꿈을 적용합니다. 긴 그림자나 그라데이션 값은 한 선언 안에서 여러 줄로 나눌 수 있습니다.
- [공통 변수](../client/assets/scss/main.scss)와 [믹스인](../client/assets/scss/mixins.scss)을 먼저 확인합니다. 기존 클래스 구조에 맞춰 `&__body`, `&.active`, `&:hover` 등을 사용합니다.

```scss
.actions {
  display: flex;
  gap: 12px;
  .button {
    --button-width: auto;
    flex: none;
    &:disabled {
      opacity: .5;
    }
  }
}
```

## JavaScript

[날짜 유틸리티](../client/libs/dates.js), [에셋 목록 상태](../client/pages/asset/use-asset-list.js), [DB 모듈](../server/libs/db.js)을 참고합니다. Vue의 스크립트 블록에도 동일하게 적용합니다.

- ES 모듈의 `import`와 `export`를 사용합니다. 상대 경로에는 대상 파일의 확장자를 적습니다. 문자열은 작은따옴표, 값 보간은 템플릿 리터럴을 사용합니다. 문장 끝에 세미콜론은 붙이지 않습니다.
- 변수와 함수는 camelCase, 클래스는 PascalCase로 작성합니다. 재할당하지 않는 값은 `const`, 재할당하는 값은 `let`으로 선언합니다. 이벤트 처리 함수에는 `onSubmit`, `onChangePage`처럼 동작을 드러내는 이름을 사용합니다.
- 함수 선언과 메서드, 여러 줄의 `if`, `else`, `for`, `try`, `catch`, `finally`는 여는 중괄호를 다음 줄에 둡니다. 짧은 조기 반환은 한 줄로 둘 수 있습니다. 화살표 함수의 블록은 `=> {`로 시작합니다.
- 짧은 객체는 `{ id, name }`처럼 쓸 수 있습니다. 여러 줄로 나눈 객체는 속성마다 줄을 바꾸고 마지막에도 쉼표를 붙입니다. Vue의 4개 기준은 템플릿 태그에 적용됩니다.
- 함수의 입력과 반환값에 설명이 필요하면 기존 JSDoc 형식을 따릅니다. 주석에는 구현만으로 알기 어려운 제약과 이유를 적습니다.

```js
async function loadItems(page)
{
  if (page < 1) return []
  const result = await request('/asset/', {
    method: 'get',
    query: { page },
  })
  return result?.data?.index || []
}

onMounted(async () => {
  items.value = await loadItems(1)
})
```

## 변경 후 확인

수정한 태그와 SCSS 선언을 diff에서 확인합니다. `git diff --check`는 공백 오류를 검사하며 속성 수와 선언 줄바꿈은 검사하지 않습니다. 코드 변경 시 [테스트 절차](testing.md)에 따라 관련 테스트와 빌드를 실행합니다.
