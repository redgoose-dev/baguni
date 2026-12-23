<template>
<article class="login">
  <img
    src="../../assets/images/bg-login.webp"
    alt="background image"
    class="background-image">
  <span class="background-glass"/>
  <div class="login-body">
    <figure class="head-symbol">
      <img
        src="../../assets/images/login-basket@3x.webp"
        width="100"
        height="100"
        alt="바구니">
    </figure>
    <h1 class="title">로그인</h1>
    <div v-if="!passwordMode" class="choices">
      <Button
        color="key-1"
        left-icon="fingerprint"
        size="big"
        :disabled="!supported || busy"
        @click="onPasskey">
        패스키로 로그인
      </Button>
      <button
        type="button"
        :disabled="busy"
        class="alternative"
        @click="showPassword">
        비밀번호로 로그인
      </button>
    </div>
    <form v-else class="form" @submit.prevent="onSubmit">
      <fieldset class="form-body">
        <legend>로그인 정보 입력</legend>
        <div class="field">
          <p><label for="id">아이디</label></p>
          <div>
            <InputText
              type="text"
              ref="idInput"
              autocomplete="username"
              id="id"
              v-model="fields.id"
              placeholder="Account ID"
              :required="true"/>
          </div>
        </div>
        <div class="field">
          <p><label for="password">비밀번호</label></p>
          <div>
            <InputText
              type="password"
              autocomplete="current-password"
              id="password"
              v-model="fields.password"
              placeholder="Password"
              :required="true"/>
          </div>
        </div>
      </fieldset>
      <nav class="submit">
        <Button
          type="submit"
          color="key-1"
          size="big"
          :disabled="busy">
          로그인
        </Button>
        <button
          v-if="supported"
          type="button"
          :disabled="busy"
          class="alternative"
          @click="onPasskey">
          패스키로 로그인
        </button>
      </nav>
    </form>
  </div>
</article>
</template>

<script setup>
import { nextTick, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { authStore } from '../../store/index.js'
import { loginWithPasskey, passkeyMessage, passkeySupport } from '../../libs/passkey.js'
import { toast } from '../../modules/toast/index.js'
import InputText from '../../components/form/input-text.vue'
import Button from '../../components/buttons/button-basic.vue'
import Checkbox from '../../components/form/checkbox.vue'

const router = useRouter()
const auth = authStore()
const fields = reactive({
  id: '',
  password: '',
  save: true,
})

const busy = ref(false)
const idInput = ref()
const passwordMode = ref(false)
const supported = ref(false)
onMounted(async () => {
  supported.value = !(await passkeySupport())
  if (!supported.value) passwordMode.value = true
})

async function showPassword()
{
  passwordMode.value = true
  await nextTick()
  idInput.value?.focus()
}

async function onPasskey()
{
  if (busy.value) return
  busy.value = true
  try
  {
    auth.setup(await loginWithPasskey(fields.save))
    await router.replace('/')
  }
  catch (error)
  {
    toast.add(passkeyMessage(error), 'error')
  }
  finally
  {
    busy.value = false
  }
}

async function onSubmit()
{
  if (busy.value) return
  busy.value = true
  try
  {
    await auth.login(fields.id, fields.password, fields.save)
    toast.add('인증성공', 'success').then()
    await router.push('/')
  }
  catch (e)
  {
    toast.add('인증하지 못했습니다.', 'error').then()
  }
  finally
  {
    busy.value = false
  }
}
</script>

<style src="./login.scss" lang="scss" scoped></style>
