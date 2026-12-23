<template>
<article class="token">
  <div class="token__wrap">
    <PageHeader title="액세스 토큰">
      액세스 토큰을 관리합니다.
      <template #side>
        <ButtonBasic
          color="key-1"
          left-icon="plus"
          @click="data.windowCreateToken = true">
          만들기
        </ButtonBasic>
      </template>
    </PageHeader>
    <div class="content">
      <div class="filters">
        <Switch
          id="include-expired"
          type="check"
          label="만료된 토큰 포함"
          :model-value="includeExpired"
          size="small"
          @update:model-value="toggleExpired"/>
      </div>
      <LoadingScreen v-if="data.loading"/>
      <ul v-else-if="data.index.length > 0" class="index">
        <li v-for="item in data.index" :key="item.id">
          <Card
            :id="item.id"
            :token="item.token"
            :expired="item.expired"
            :name="item.name"
            :created-at="item.created_at"
            @expire-token="onExpireToken"/>
        </li>
      </ul>
      <EmptyContent
        v-else
        message="토큰 데이터가 없습니다."
        class="empty"/>
      <nav class="paginate">
        <Paginate
          :model-value="page"
          :total="data.total"
          :size="size"
          :range="10"
          @update:model-value="onChangePage"/>
      </nav>
    </div>
  </div>
</article>
<teleport to="#modal">
  <Modal
    :open="data.windowCreateToken"
    :hide-scroll="true"
    :use-shortcut="true"
    animation="bottom-up"
    @close="data.windowCreateToken = false">
    <CreateToken
      @submit="fetch"
      @close="data.windowCreateToken = false"/>
  </Modal>
</teleport>
</template>

<script setup>
import { reactive, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { authStore } from '../../store/index.js'
import { request } from '../../libs/api.js'
import Switch from '../../components/form/switch.vue'
import { toast } from '../../modules/toast/index.js'
import PageHeader from '../../components/content/page-header.vue'
import LoadingScreen from '../../components/asset/loading/screen.vue'
import EmptyContent from '../../components/content/empty-content.vue'
import Paginate from '../../components/navigation/paginate.vue'
import Card from './components/card.vue'
import ButtonBasic from '../../components/buttons/button-basic.vue'
import Modal from '../../components/modal/index.vue'
import CreateToken from './components/create-token.vue'

const router = useRouter()
const route = useRoute()
const auth = authStore()
const data = reactive({
  loading: true,
  total: 0,
  index: [],
  windowCreateToken: false,
})
const page = computed(() => {
  const value = Number(route.query.page)
  return Number.isSafeInteger(value) && value > 0 ? value : 1
})
const includeExpired = computed(() => route.query.include_expired === '1')
const size = computed(() => auth.preference?.token?.pagePerCount || 24)
let generation = 0

watch([page, includeExpired], fetch, { immediate: true })

async function fetch()
{
  const current = ++generation
  data.loading = true
  try
  {
    const res = await request('/token/', {
      method: 'get',
      query: {
        page: page.value,
        size: size.value,
        include_expired: includeExpired.value ? 1 : undefined,
      },
    })
    if (current !== generation) return
    data.total = res?.data?.total || 0
    data.index = res?.data?.index || []
    const last = Math.max(1, Math.ceil(data.total / size.value))
    if (page.value > last)
    {
      await router.replace({ query: { ...route.query, page: last > 1 ? last : undefined } })
    }
  }
  catch (error)
  {
    if (current === generation) toast.add(error.message, 'error')
  }
  finally
  {
    if (current === generation) data.loading = false
  }
}

function toggleExpired(enabled)
{
  return router.push({
    query: {
      ...route.query,
      page: undefined,
      include_expired: enabled ? '1' : undefined,
    },
  })
}

function onChangePage(page)
{
  return router.push({ query: { ...route.query, page: page > 1 ? page : undefined } })
}

async function onExpireToken(id)
{
  if (!confirm('정말로 토큰을 만료시킬까요?\n토큰을 만료하면 복구할 수 없습니다.')) return
  try
  {
    await request(`/token/${id}/`, {
      method: 'delete',
    })
    fetch().then()
    toast.add('토큰을 만료했습니다.', 'success').then()
  }
  catch (_e)
  {
    toast.add('토큰을 만료하지 못했습니다.', 'error').then()
  }
}
</script>

<style src="./index.scss" lang="scss" scoped></style>
