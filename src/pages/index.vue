<template>
  <view class="page">
    <view class="hero">
      <view class="top">
        <text class="brand">LibreTV</text>
        <view class="top-actions">
          <text class="gear" @click="goLive">直播</text>
          <text class="gear" @click="goSettings">源管理</text>
        </view>
      </view>
      <view class="search-bar">
        <input
          class="input"
          v-model="keyword"
          confirm-type="search"
          placeholder="搜索电影 / 剧集 / 动漫"
          @confirm="onSearch"
        />
        <button class="btn" size="mini" type="primary" :loading="loading" @click="onSearch">搜索</button>
        <button v-if="searched" class="btn ghost" size="mini" @click="backHome">首页</button>
      </view>
      <text class="meta">
        搜索源 {{ sourceCount }} 个
        <text v-if="pausedCount"> · 已自动停用 {{ pausedCount }} 个</text>
        · 同名已合并
      </text>
    </view>

    <view class="body">
      <view v-if="recent.length && !searched" class="section">
        <view class="section-head">
          <text class="section-title">继续观看</text>
          <text class="section-action" @click="clearRecent">清空</text>
        </view>
        <scroll-view scroll-x class="h-scroll">
          <view
            v-for="h in recent"
            :key="h.title + h.updatedAt"
            class="h-item"
            @click="resumeWatch(h)"
          >
            <image class="h-cover" :src="h.pic" mode="aspectFill" />
            <text class="h-name">{{ h.title }}</text>
            <text class="h-sub">{{ h.epName || `第${(h.epIndex || 0) + 1}集` }}</text>
          </view>
        </scroll-view>
      </view>

      <view v-if="!searched" class="section">
        <view class="section-head">
          <text class="section-title">{{ catTitle }}</text>
          <text class="section-action" @click="loadHot">刷新</text>
        </view>
        <scroll-view scroll-x class="cats">
          <text
            v-for="c in categories"
            :key="c.key"
            class="cat"
            :class="{ on: rootKey === c.key }"
            @click="pickRoot(c)"
          >{{ c.name }}</text>
        </scroll-view>
        <scroll-view v-if="midCats.length" scroll-x class="cats sub">
          <text
            v-for="c in midCats"
            :key="c.key"
            class="cat sub-cat"
            :class="{ on: midKey === c.key }"
            @click="pickMid(c)"
          >{{ c.name }}</text>
        </scroll-view>
        <scroll-view v-if="leafCats.length" scroll-x class="cats leaf">
          <text
            v-for="c in leafCats"
            :key="c.key"
            class="cat leaf-cat"
            :class="{ on: leafKey === c.key }"
            @click="pickLeaf(c)"
          >{{ c.name }}</text>
        </scroll-view>
        <view v-if="hotLoading" class="hint">正在加载{{ catTitle }}…</view>
        <view v-else-if="hotError" class="hint">{{ hotError }}</view>
        <view v-else-if="!hotList.length" class="hint">暂无{{ catTitle }}。到源管理点「全部恢复」，再回来点刷新</view>
        <view v-else class="hot-grid">
          <view
            v-for="item in hotList"
            :key="item.key"
            class="hot-card"
            @click="openGroup(item)"
          >
            <image class="hot-cover" :src="item.pic" mode="aspectFill" />
            <text class="hot-name">{{ item.name }}</text>
            <text class="hot-sub">{{ item.sources.length }} 源 · {{ item.remarks || item.type || '更新' }}</text>
          </view>
        </view>
      </view>

      <view v-if="errors.length" class="warn">
        <text v-for="(e, i) in errors" :key="i" class="warn-line">{{ e }}</text>
      </view>

      <view v-if="searched">
        <view v-if="!loading && !results.length" class="empty">没有结果，换个词或检查源是否可用</view>
        <view
          v-for="item in results"
          :key="item.key"
          class="card"
          @click="openGroup(item)"
        >
          <image class="cover" :src="item.pic" mode="aspectFill" />
          <view class="info">
            <text class="name">{{ item.name }}</text>
            <text class="sub">{{ item.sources.length }} 个源 · {{ item.remarks || item.type || '点播' }}</text>
            <text class="sub sources-line">{{ sourceNames(item) }}</text>
            <text v-if="progressTip(item)" class="prog">{{ progressTip(item) }}</text>
          </view>
          <text class="chev">展开</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { enabledSources, loadSources } from '../utils/sources.js'
import {
  searchAll,
  fetchCategory,
  HOME_CATEGORIES,
  findNodeByKey,
  pathByKey,
  firstFetchNode,
} from '../utils/cms.js'
import { mergeByTitle } from '../utils/merge.js'
import { markSourceSuccess, markSourceFailure, isSourcePaused } from '../utils/health.js'
import { listRecent, clearHistory, getProgress } from '../utils/history.js'

const keyword = ref('')
const loading = ref(false)
const searched = ref(false)
const results = ref([])
const errors = ref([])
const sourceCount = ref(0)
const pausedCount = ref(0)
const recent = ref([])
const hotList = ref([])
const hotLoading = ref(false)
const hotError = ref('')
const categories = HOME_CATEGORIES
const rootKey = ref('hot')
const midKey = ref('')
const leafKey = ref('')
const catId = ref('hot')

const midCats = computed(() => findNodeByKey(rootKey.value)?.children || [])
const leafCats = computed(() => {
  if (!midKey.value) return []
  return findNodeByKey(midKey.value)?.children || []
})
const catTitle = computed(() => {
  const path = pathByKey(leafKey.value || midKey.value || rootKey.value)
  const names = path.map((n) => n.name).filter((n) => n && n !== '全部')
  return names.length ? names.join(' · ') : '热播'
})
let hotSeq = 0

function applyFetch(node) {
  const leaf = firstFetchNode(node)
  if (!leaf?.id) return false
  catId.value = leaf.id
  leafKey.value = leaf.key
  return true
}

function pickRoot(c) {
  rootKey.value = c.key
  midKey.value = ''
  leafKey.value = ''
  if (!c.children?.length) {
    catId.value = c.id || 'hot'
    leafKey.value = c.key
    loadHot()
    return
  }
  const firstMid = c.children[0]
  midKey.value = firstMid.key
  if (firstMid.children?.length) {
    applyFetch(firstMid.children[0])
  } else {
    applyFetch(firstMid)
  }
  loadHot()
}

function pickMid(c) {
  midKey.value = c.key
  leafKey.value = ''
  if (c.children?.length) {
    applyFetch(c.children[0])
  } else {
    applyFetch(c)
  }
  loadHot()
}

function pickLeaf(c) {
  leafKey.value = c.key
  if (c.id) catId.value = c.id
  loadHot()
}

function refreshMeta() {
  sourceCount.value = enabledSources().length
  const allOn = loadSources().filter((s) => s.enabled && s.url)
  pausedCount.value = allOn.filter((s) => isSourcePaused(s.id)).length
  recent.value = listRecent(12)
}

async function loadHot() {
  const seq = ++hotSeq
  const name = catTitle.value
  let sources = enabledSources()
  const paused = pausedCount.value
  if (!sources.length) {
    sources = enabledSources({ includePaused: true })
  }
  if (!sources.length) {
    hotList.value = []
    hotError.value = '没有启用的点播源，请到源管理打开几个源'
    return
  }
  hotLoading.value = true
  hotError.value = ''
  hotList.value = []
  try {
    const flat = await fetchCategory(sources, catId.value, { limit: 30, perSource: 16 })
    if (seq !== hotSeq) return
    hotList.value = mergeByTitle(flat).slice(0, 24)
    if (!hotList.value.length) {
      hotError.value = paused
        ? `${name}没加载到。源之前被自动停用了，请到源管理点「全部恢复」后再刷新`
        : `${name}没加载到。请确认开发服务已重启（npm run dev:h5），再点刷新`
    }
  } catch (e) {
    if (seq !== hotSeq) return
    hotList.value = []
    hotError.value = e?.message || `${name}加载失败`
  } finally {
    if (seq === hotSeq) hotLoading.value = false
  }
}

onShow(() => {
  refreshMeta()
  if (!searched.value && !hotList.value.length && !hotLoading.value) loadHot()
})

function sourceNames(item) {
  return item.sources.map((s) => s.sourceName).slice(0, 4).join(' / ')
    + (item.sources.length > 4 ? '…' : '')
}

function progressTip(item) {
  const p = getProgress(item.name)
  if (!p) return ''
  const ep = p.epName || `第${(p.epIndex || 0) + 1}集`
  if (p.position > 30) {
    const m = Math.floor(p.position / 60)
    const s = Math.floor(p.position % 60)
    return `看到 ${ep} ${m}:${String(s).padStart(2, '0')}`
  }
  return `看到 ${ep}`
}

async function onSearch() {
  const kw = keyword.value.trim()
  if (!kw) {
    uni.showToast({ title: '请输入关键词', icon: 'none' })
    return
  }
  const sources = enabledSources()
  if (!sources.length) {
    uni.showToast({ title: '没有可用源（可能都被自动停用了）', icon: 'none' })
    return
  }

  loading.value = true
  searched.value = true
  results.value = []
  errors.value = []

  try {
    const packs = await searchAll(sources, kw, {
      onSuccess: (source) => markSourceSuccess(source.id),
      onFailure: (source, msg) => markSourceFailure(source.id, msg),
    })
    const merged = []
    const fails = []
    const pausedNow = []
    for (const p of packs) {
      if (p.error) {
        fails.push(`${p.source.name}: ${p.error}`)
        if (isSourcePaused(p.source.id)) pausedNow.push(p.source.name)
      }
      merged.push(...p.list)
    }
    results.value = mergeByTitle(merged)
    errors.value = fails.slice(0, 6)
    if (pausedNow.length) {
      errors.value.unshift(`已自动停用：${pausedNow.join('、')}`)
    }
    refreshMeta()
  } finally {
    loading.value = false
  }
}

function backHome() {
  searched.value = false
  results.value = []
  errors.value = []
  keyword.value = ''
  if (!hotList.value.length) loadHot()
}

function openGroup(item) {
  uni.setStorageSync('detail_group', item)
  uni.navigateTo({ url: '/pages/detail' })
}

function resumeWatch(h) {
  if (!h.sourceUrl || !h.vodId) {
    keyword.value = h.title
    onSearch()
    return
  }
  uni.setStorageSync('detail_group', {
    key: h.title,
    name: h.title,
    pic: h.pic,
    sources: [{
      vodId: h.vodId,
      name: h.title,
      pic: h.pic,
      sourceId: h.sourceId,
      sourceName: h.sourceName,
      sourceUrl: h.sourceUrl,
    }],
    preferFrom: h.from,
    preferEpIndex: h.epIndex,
    preferPosition: h.position,
  })
  uni.navigateTo({ url: '/pages/detail?resume=1' })
}

function clearRecent() {
  clearHistory()
  recent.value = []
}

function goSettings() {
  uni.navigateTo({ url: '/pages/settings' })
}

function goLive() {
  uni.navigateTo({ url: '/pages/live' })
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: #0b0b0f;
  color: #f5f5f5;
  display: flex;
  flex-direction: column;
}

.hero {
  padding: 56rpx 32rpx 24rpx;
  background: linear-gradient(180deg, #1a1520 0%, #0b0b0f 100%);
}

.top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 28rpx;
}

.brand {
  font-size: 44rpx;
  font-weight: 700;
}

.top-actions {
  display: flex;
  gap: 12rpx;
}

.gear {
  font-size: 26rpx;
  color: #c4b5a0;
  padding: 10rpx 18rpx;
  border: 1rpx solid rgba(196, 181, 160, 0.35);
  border-radius: 999rpx;
}

.search-bar {
  display: flex;
  gap: 12rpx;
  align-items: center;
}

.input {
  flex: 1;
  height: 80rpx;
  padding: 0 24rpx;
  border-radius: 16rpx;
  background: #16161d;
  color: #fff;
  font-size: 28rpx;
}

.btn {
  height: 80rpx;
  line-height: 80rpx;
  padding: 0 22rpx;
  margin: 0;
}

.btn.ghost {
  background: transparent;
  color: #d1d5db;
  border: 1rpx solid rgba(255, 255, 255, 0.16);
}

.meta {
  display: block;
  margin-top: 16rpx;
  font-size: 22rpx;
  color: #8b8494;
}

.body {
  padding: 8rpx 0 40rpx;
  box-sizing: border-box;
}

.section {
  padding: 8rpx 0 20rpx 24rpx;
}

.section-head {
  display: flex;
  justify-content: space-between;
  padding-right: 24rpx;
  margin-bottom: 14rpx;
}

.section-title {
  font-size: 30rpx;
  font-weight: 600;
}

.section-action {
  font-size: 24rpx;
  color: #8b8494;
}

.cats {
  white-space: nowrap;
  margin: 0 0 10rpx;
}

.cats.leaf {
  margin-bottom: 16rpx;
}

.cat {
  display: inline-block;
  margin-right: 12rpx;
  padding: 10rpx 24rpx;
  border-radius: 999rpx;
  background: #18181f;
  color: #aaa;
  font-size: 26rpx;
}

.cat.sub-cat {
  padding: 6rpx 20rpx;
  font-size: 24rpx;
  background: #14141a;
  border: 1rpx solid rgba(255, 255, 255, 0.1);
}

.cat.leaf-cat {
  padding: 4rpx 18rpx;
  font-size: 22rpx;
  background: transparent;
  border: 1rpx solid rgba(255, 255, 255, 0.1);
  color: #9a93a3;
}

.cat.on {
  color: #f0d9b5;
  background: #3d2f24;
}

.cat.sub-cat.on,
.cat.leaf-cat.on {
  border-color: #c4a574;
  color: #f0d9b5;
  background: #3d2f24;
}

.h-scroll {
  white-space: nowrap;
}

.h-item {
  display: inline-block;
  width: 160rpx;
  margin-right: 16rpx;
  vertical-align: top;
}

.h-cover {
  width: 160rpx;
  height: 220rpx;
  border-radius: 12rpx;
  background: #222;
}

.h-name,
.h-sub {
  display: block;
  width: 160rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.h-name {
  margin-top: 8rpx;
  font-size: 24rpx;
}

.h-sub {
  font-size: 20rpx;
  color: #8b8494;
}

.hint {
  padding: 24rpx 24rpx 24rpx 0;
  color: #8b8494;
  font-size: 26rpx;
}

.hot-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 18rpx 16rpx;
  padding-right: 24rpx;
}

.hot-card {
  width: calc(33.33% - 12rpx);
}

.hot-cover {
  width: 100%;
  height: 260rpx;
  border-radius: 12rpx;
  background: #222;
}

.hot-name,
.hot-sub {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hot-name {
  margin-top: 8rpx;
  font-size: 24rpx;
}

.hot-sub {
  font-size: 20rpx;
  color: #8b8494;
}

.warn {
  padding: 12rpx 32rpx;
}

.warn-line {
  display: block;
  font-size: 22rpx;
  color: #d4a373;
  line-height: 1.5;
}

.empty {
  padding: 80rpx 32rpx;
  text-align: center;
  color: #8b8494;
  font-size: 28rpx;
}

.card {
  display: flex;
  gap: 20rpx;
  padding: 18rpx;
  margin: 0 24rpx 16rpx;
  border-radius: 18rpx;
  background: #14141a;
  align-items: center;
}

.cover {
  width: 140rpx;
  height: 196rpx;
  border-radius: 12rpx;
  background: #222;
  flex-shrink: 0;
}

.info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
  min-width: 0;
}

.name {
  font-size: 30rpx;
  font-weight: 600;
}

.sub {
  font-size: 24rpx;
  color: #9a93a3;
}

.sources-line {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prog {
  font-size: 22rpx;
  color: #c4a574;
}

.chev {
  font-size: 22rpx;
  color: #6f6878;
}
</style>
