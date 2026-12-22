<template>
<div class="explorer">
  <div class="explorer__wrap">
    <PageHeader title="에셋 탐색하기">
      바구니에서 등록한 에셋을 찾아봅니다.
      <template #side>
        <ButtonBasic
          size="small"
          left-icon="filter"
          :color="asset.filter.open ? 'key-3' : ''"
          class="explorer__toggle-filter"
          @click="toggleFilter">
          필터
        </ButtonBasic>
      </template>
    </PageHeader>
    <div :class="[
      'explorer__body',
      asset.filter.open && 'open-filter',
    ]">
      <div class="explorer__content">
        <LoadingScreen v-if="data.loading"/>
        <ul
          v-else-if="$index?.length > 0"
          :class="[
            'explorer__index',
            asset.filter.indexTheme === 'list' && 'list',
            asset.filter.indexTheme === 'thumbnail' && 'thumbnail',
          ]">
          <li v-for="item in $index">
            <ImageItem
              :to="`/asset/${item.id}/`"
              :image="item.thumbnail"
              :title="item.title"
              :meta="[ item.regdate ]"
              :theme="asset.filter.indexTheme"
              class="item">
              <template #body>
                <nav class="item-nav">
                  <router-link :to="`/asset/${item.id}/edit/`">수정</router-link>
                  <button
                    type="button"
                    @click.prevent="onClickManageCollection(item.id)">
                    컬렉션
                  </button>
                  <button
                    type="button"
                    @click.prevent="onClickRemove(item.id)">
                    삭제하기
                  </button>
                </nav>
              </template>
            </ImageItem>
          </li>
        </ul>
        <EmptyContent
          v-else
          message="에셋 데이터가 없습니다."
          class="explorer__empty"/>
        <nav class="explorer__paginate">
          <Paginate
            :model-value="queryParams.page"
            :total="data.total"
            :size="asset.indexSize"
            :range="asset.paginateSize"
            @update:model-value="navigate($event)"/>
        </nav>
      </div>
      <div class="explorer__filter">
        <Filter
          :total="data.total"
          :q="queryParams.q"
          @update-keyword="navigate(1, $event)"
          @update="updateFilters()"
          @reset="updateFilters(true)"/>
      </div>
    </div>
  </div>
</div>
<teleport to="#modal">
  <Modal
    :open="collection.open"
    :hide-scroll="true"
    :use-shortcut="true"
    animation="bottom-up"
    @close="collection.open = false">
    <SelectCollection
      :asset-id="collection.assetId"
      @submit="collection.open = false"
      @close="collection.open = false"/>
  </Modal>
</teleport>
</template>

<script setup>
import { reactive, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { authStore, assetStore } from '../../store/index.js'
import { request } from '../../libs/api.js'
import { useAssetList } from './use-asset-list.js'
import { dateFormat, getDateRangeForQuery } from '../../libs/dates.js'
import { toast } from '../../modules/toast/index.js'
import PageHeader from '../../components/content/page-header.vue'
import Filter from './components/filter.vue'
import Paginate from '../../components/navigation/paginate.vue'
import ImageItem from '../../components/content/image/index.vue'
import LoadingScreen from '../../components/asset/loading/screen.vue'
import EmptyContent from '../../components/content/empty-content.vue'
import Modal from '../../components/modal/index.vue'
import ButtonBasic from '../../components/buttons/button-basic.vue'
import SelectCollection from '../collection/select-collection/index.vue'

const router = useRouter()
const route = useRoute()
const auth = authStore()
const asset = assetStore()
const { queryParams, data, refresh, navigate, updateFilters } = useAssetList(
  route, router, loadAssets, error => toast.add(error.message, 'error'),
)
const collection = reactive({
  assetId: undefined,
  open: false,
})

const $index = computed(() => {
  if (!(data.index?.length > 0)) return []
  return data.index.map(item => {
    const { id, title, description, cover_file_id, file_id, type, created_at } = item
    let thumbnail = cover_file_id ? `/file/${cover_file_id}/?_a=${auth.token}` : undefined
    if (!thumbnail && /^image/.test(type))
    {
      thumbnail = file_id ? `/file/${file_id}/?w=480&h=320&q=75&t=cover&_a=${auth.token}` : undefined
    }
    return {
      id,
      title,
      description,
      thumbnail,
      regdate: dateFormat(new Date(created_at), '{yyyy}-{MM}-{dd}'),
    }
  })
})

async function loadAssets({ page, q })
{
  const query = {
    page,
    size: asset.indexSize,
    order: asset.filter.order || undefined,
    sort: asset.filter.sort || undefined,
    date_start: asset.filter.dateStart,
    date_end: asset.filter.dateEnd,
    file_type: asset.filter.fileType,
    tags: asset.filter.tags?.length > 0 ? asset.filter.tags.map(o => (o.id)).join(',') : undefined,
    q,
  }
  // filtering query
  if (!(query.page > 1)) delete query.page
  if (!query.q) delete query.q
  if (!query.file_type || query.file_type === 'all') delete query.file_type
  if (!query.order || query.order === 'id') delete query.order
  if (!query.sort || query.sort === 'desc') delete query.sort
  if (!query.size || query.size === 24) delete query.size
  const dateRange = getDateRangeForQuery(query.date_start, query.date_end)
  if (dateRange)
  {
    query.date_start = dateRange.date_start
    query.date_end = dateRange.date_end
  }
  else
  {
    delete query.date_start
    delete query.date_end
  }
  // request api
  const res = await request(`/asset/`, {
    method: 'get',
    query,
  })
  return res?.data
}

async function onClickRemove(id)
{
  if (!confirm('정말로 에셋을 삭제할까요? 삭제하면 다시 복구할 수 없습니다.')) return
  await request(`/asset/${id}/`, { method: 'delete' })
  toast.add('에셋을 삭제했습니다.', 'success').then()
  await refresh()
}

function onClickManageCollection(assetId)
{
  collection.assetId = assetId
  collection.open = true
}

function toggleFilter()
{
  asset.filter.open = !asset.filter.open
  asset.saveFilter()
}
</script>

<style src="./index.scss" lang="scss" scoped></style>
