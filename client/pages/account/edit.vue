<template>
<article
  :class="props.providerId ? 'edit-dialog' : 'edit-account'"
  @keydown.esc.stop="cancel">
  <div class="edit-account__wrap">
    <ModalHeader v-if="props.providerId" title="계정 수정하기"/>
    <PageHeader v-else title="계정 수정하기">
      비밀번호 타입의 계정을 수정합니다.
    </PageHeader>
    <LoadingScreen v-if="state.loading"/>
    <Post
      v-else-if="state.data"
      :cancelable="!!props.providerId"
      @cancel="cancel"
      :processing="state.processing"
      :data="state.data"
      @submit="onSubmit"/>
    <EmptyContent v-else message="계정 데이터가 없습니다."/>
  </div>
  <ModalClose
    v-if="props.providerId"
    aria-label="닫기"
    :disabled="state.processing"
    @click="cancel"/>
</article>
</template>

<script setup>
import { reactive, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { error, success } from '../../libs/reactions.js'
import { request, formData } from '../../libs/api.js'
import { authStore } from '../../store/index.js'
import ModalHeader from '../../components/modal/header.vue'
import ModalClose from '../../components/modal/close.vue'
import LoadingScreen from '../../components/asset/loading/screen.vue'
import PageHeader from '../../components/content/page-header.vue'
import Post from './components/post.vue'
import EmptyContent from '../../components/content/empty-content.vue'

const props = defineProps({ providerId: Number })
const emits = defineEmits([ 'close', 'saved', 'processing' ])
const router = useRouter()
const route = useRoute()
const auth = authStore()
const id = props.providerId || route.params.id
const state = reactive({
  loading: true,
  processing: false,
  data: null,
})

onMounted(async () => {
  try
  {
    const res = await request(`/provider/${id}/`)
    if (res.data.code !== 'password')
    {
      throw new Error('비밀번호 타입의 계정이 아닙니다.')
    }
    state.data = res.data
  }
  catch (_e)
  {
    error('계정 데이터를 불러오지 못했습니다.', _e)
  }
  finally
  {
    state.loading = false
  }
})

function cancel()
{
  if (!state.processing) emits('close')
}

async function onSubmit(body)
{
  if (state.processing) return
  emits('processing', true)
  try
  {
    state.processing = true
    await request(`/provider/${id}/`, {
      method: 'patch',
      body: formData(body),
    })
    success('계정을 수정했습니다.')
    await auth.update(body)
    if (props.providerId) emits('saved')
    else await router.push('/account/')
  }
  catch (_e)
  {
    error('계정을 수정하지 못했습니다.', _e)
  }
  finally
  {
    state.processing = false
    emits('processing', false)
  }
}
</script>

<style lang="scss" scoped>
.edit-dialog {
  width: min(520px, 94vw);
  max-height: 90dvh;
  overflow: auto;
  padding: var(--size-modal-window-padding);
  box-sizing: border-box;
  :deep(.input-text) {
    max-width: 100%;
  }
  :deep(.fields) {
    min-width: 0;
    gap: 18px;
  }
  :deep(.bottom-nav) {
    margin-top: 28px;
  }
}
.edit-account {
  margin: var(--size-content-margin-top) 0 0;
  padding: 0 var(--size-side-padding);
  &__wrap {
    margin: 0 auto;
    max-width: var(--size-content-width);
  }
}
</style>
