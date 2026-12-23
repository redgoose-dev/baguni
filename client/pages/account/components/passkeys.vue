<template>
<section class="passkeys" :inert="editing">
  <header>
    <h2>
      <Icon name="fingerprint"/>
      {{loaded && !notice ? `${keys.length}개의 패스키` : '패스키'}}
    </h2>
    <Button
      v-if="loaded && !notice"
      size="small"
      left-icon="plus"
      :disabled="busy"
      color="key-1"
      @click="select(null)">
      패스키 추가
    </Button>
  </header>
  <ShadowBox class="passkeys__body">
    <p v-if="notice" class="message">{{notice}}</p>
    <p v-else-if="!loaded" class="message">패스키를 불러오는 중입니다.</p>
    <template v-else>
      <ul v-if="keys.length">
        <li v-for="item in keys" :key="item.id" :class="{ selected: selected?.id === item.id }">
          <span class="symbol"><Icon name="key-round"/></span>
          <div class="details">
            <strong>{{item.name}}</strong>
            <div class="dates">
              <span>등록일 {{item.created_at.slice(0, 10)}}</span>
              <span>{{item.last_used_at ? '마지막 사용 ' + item.last_used_at.slice(0, 10) : '사용 기록 없음'}}</span>
            </div>
          </div>
          <Button
            size="small"
            left-icon="trash-2"
            :disabled="busy"
            color="danger"
            @click="select(item)">
            삭제
          </Button>
        </li>
      </ul>
      <p v-else class="message">
        등록된 패스키가 없습니다. 패스키를 추가하면 지문, 얼굴 인식 또는 PIN으로 로그인할 수 있습니다.
      </p>
    </template>
  </ShadowBox>
</section>
<teleport to="#modal">
  <Modal
    :open="editing"
    :hide-scroll="true"
    :use-shortcut="true"
    aria-labelledby="passkey-title"
    animation="bottom-up"
    @close="cancel">
    <article class="passkey-dialog" @keydown.esc.stop.prevent="cancel">
      <ModalHeader id="passkey-title" :title="selected ? '패스키 삭제' : '패스키 추가'"/>
      <form @submit.prevent="submit">
        <p v-if="selected">‘{{selected.name}}’ 패스키를 이 계정에서 삭제합니다. 기기에는 남아 있을 수 있습니다.</p>
        <label v-else>
          패스키 이름
          <InputText
            ref="nameInput"
            v-model="name"
            placeholder="예: 내 노트북"
            :maxlength="60"
            required
            :disabled="busy"/>
        </label>
        <label>
          현재 비밀번호
          <InputText
            ref="passwordInput"
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="계정 비밀번호"
            required
            :disabled="busy"/>
        </label>
        <p v-if="failure" role="alert">{{failure}}</p>
        <div class="actions">
          <Button :disabled="busy" @click="cancel">취소</Button>
          <Button type="submit" :color="selected ? 'danger' : 'key-3'" :disabled="busy">
            {{selected ? '패스키 삭제' : '패스키 등록'}}
          </Button>
        </div>
      </form>
      <ModalClose aria-label="닫기" :disabled="busy" @click="cancel"/>
    </article>
  </Modal>
</teleport>
</template>

<script setup>
import { nextTick, onMounted, ref, watch } from 'vue'
import { request } from '../../../libs/api.js'
import { passkeySupport, registerPasskey, passkeyMessage } from '../../../libs/passkey.js'
import { toast } from '../../../modules/toast/index.js'
import Icon from '../../../components/icons/index.vue'
import ShadowBox from '../../../components/content/shadow-box.vue'
import Button from '../../../components/buttons/button-basic.vue'
import InputText from '../../../components/form/input-text.vue'
import Modal from '../../../components/modal/index.vue'
import ModalHeader from '../../../components/modal/header.vue'
import ModalClose from '../../../components/modal/close.vue'

const keys = ref([])
const notice = ref('')
const loaded = ref(false)
const busy = ref(false)
const editing = ref(false)
const selected = ref(null)
const name = ref('')
const password = ref('')
const failure = ref('')
const nameInput = ref()
const passwordInput = ref()
let trigger

watch(editing, async open => {
  await nextTick()
  if (open)
  {
    const input = selected.value ? passwordInput : nameInput
    input.value?.focus()
  }
  else
  {
    trigger?.focus({ preventScroll: true })
  }
}, { flush: 'post' })

onMounted(async () => {
  notice.value = await passkeySupport()
  if (!notice.value) await refresh()
})

async function refresh()
{
  try
  {
    keys.value = (await request('/passkey/')).data
    loaded.value = true
  }
  catch
  {
    notice.value = '패스키 목록을 불러오지 못했습니다.'
  }
}

function select(item)
{
  trigger = document.activeElement
  failure.value = ''
  selected.value = item
  name.value = ''
  password.value = ''
  editing.value = true
}

function cancel()
{
  if (!busy.value) close()
}

function close()
{
  name.value = ''
  failure.value = ''
  selected.value = null
  password.value = ''
  editing.value = false
}

async function submit()
{
  if (busy.value || !editing.value) return
  failure.value = ''
  busy.value = true
  try
  {
    if (selected.value)
    {
      await request(`/passkey/${selected.value.id}/`, {
        method: 'DELETE',
        body: { password: password.value },
      })
    }
    else
    {
      await registerPasskey(name.value, password.value)
    }
    toast.add(selected.value ? '패스키를 삭제했습니다.' : '패스키를 등록했습니다.', 'success')
    await refresh()
    close()
  }
  catch (error)
  {
    failure.value = passkeyMessage(error)
  }
  finally
  {
    password.value = ''
    busy.value = false
  }
}
</script>

<style src="./passkeys.scss" lang="scss" scoped></style>
