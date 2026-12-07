<template>
  <view class="page">
    <view v-if="loading" class="center">加载中…</view>
    <view v-else-if="error" class="center">{{ error }}</view>
    <template v-else-if="detail">
      <view class="head">
        <image class="cover" :src="detail.pic || groupPic" mode="aspectFill" />
        <view class="meta">
          <text class="name">{{ detail.name }}</text>
          <text class="line">{{ activeSource?.sourceName }} · {{ detail.remarks || detail.type }}</text>
          <text class="line">{{ [detail.year, detail.area].filter(Boolean).join(' · ') }}</text>
          <text v-if="progressText" class="prog">{{ progressText }}</text>
        </view>
      </view>

      <text v-if="detail.content" class="plot">{{ detail.content }}</text>

      <view v-if="sources.length > 1" class="section">
        <view class="label-row">
          <text class="label">换源（同名 {{ sources.length }} 个）</text>
          <text class="speed-btn" @click="runSpeed">{{ speeding ? '测速中…' : '跨源测速' }}</text>
        </view>
        <scroll-view scroll-x class="tabs">
          <text
            v-for="(s, i) in sources"
            :key="s.sourceId + s.vodId"
            class="tab"
            :class="{ on: i === sourceIndex }"
            @click="switchSource(i)"
          >{{ s.sourceName }}<text v-if="s.speedLabel" class="spd"> {{ s.speedLabel }}</text></text>
        </scroll-view>
      </view>

      <view v-if="detail.groups.length" class="section">
        <text class="label">线路</text>
        <scroll-view scroll-x class="tabs">
          <text
            v-for="(g, i) in detail.groups"
            :key="g.from + i"
            class="tab"
            :class="{ on: i === groupIndex }"
            @click="groupIndex = i"
          >{{ g.from }}</text>
        </scroll-view>

        <view class="eps">
          <text
            v-for="(ep, i) in currentEps"
            :key="ep.url + i"
            class="ep"
            :class="{ on: i === highlightEp }"
            @click="play(i)"
          >{{ ep.name }}</text>
        </view>
      </view>
      <view v-else class="center">该资源没有可播放地址</view>
    </template>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { fetchDetail, sortSources } from '../utils/cms.js'
import { getProgress } from '../utils/history.js'
import { markSourceSuccess, markSourceFailure } from '../utils/health.js'
import { rankSourcesBySpeed } from '../utils/speed.js'

const loading = ref(true)
const error = ref('')
const detail = ref(null)
const sources = ref([])
const sourceIndex = ref(0)
const groupIndex = ref(0)
const speeding = ref(false)
const groupPic = ref('')
const preferEpIndex = ref(0)
const preferFrom = ref('')
const preferPosition = ref(0)
const titleName = ref('')

const activeSource = computed(() => sources.value[sourceIndex.value])
const currentEps = computed(() => detail.value?.groups?.[groupIndex.value]?.episodes || [])
const highlightEp = computed(() => preferEpIndex.value)

const progressText = computed(() => {
  const p = getProgress(titleName.value || detail.value?.name)
  if (!p) return ''
  const ep = p.epName || `第${(p.epIndex || 0) + 1}集`
  if (p.position > 30) {
    const m = Math.floor(p.position / 60)
    const s = Math.floor(p.position % 60)
    return `上次看到 ${ep} ${m}:${String(s).padStart(2, '0')}`
  }
  return `上次看到 ${ep}`
})

onLoad(async (query) => {
  const group = uni.getStorageSync('detail_group')
  if (!group?.sources?.length) {
    error.value = '缺少影片信息'
    loading.value = false
    return
  }

  sources.value = sortSources(group.sources)
  groupPic.value = group.pic || ''
  titleName.value = group.name || ''
  preferFrom.value = group.preferFrom || ''
  preferEpIndex.value = Number(group.preferEpIndex) || 0
  preferPosition.value = Number(group.preferPosition) || 0
  sourceIndex.value = 0

  const hist = getProgress(group.name)
  if (hist && !query.resume) {
    const idx = sources.value.findIndex(
      (s) => s.sourceUrl === hist.sourceUrl && s.vodId === hist.vodId,
    )
    if (idx >= 0) sourceIndex.value = idx
    preferFrom.value = preferFrom.value || hist.from || ''
    preferEpIndex.value = hist.epIndex || 0
    preferPosition.value = hist.position || 0
  }

  await loadCurrent()
})

async function loadCurrent() {
  const s = activeSource.value
  if (!s) return
  loading.value = true
  error.value = ''
  try {
    const d = await fetchDetail(s.sourceUrl, s.vodId)
    detail.value = d
    markSourceSuccess(s.sourceId)
    // 优先匹配历史线路名
    let gi = 0
    if (preferFrom.value) {
      const found = d.groups.findIndex((g) => g.from === preferFrom.value)
      if (found >= 0) gi = found
    }
    groupIndex.value = gi
    const eps = d.groups[gi]?.episodes || []
    if (preferEpIndex.value >= eps.length) preferEpIndex.value = Math.max(0, eps.length - 1)
  } catch (e) {
    markSourceFailure(s.sourceId, e?.message || '详情失败')
    error.value = e?.message || '详情加载失败'
    detail.value = null
  } finally {
    loading.value = false
  }
}

async function switchSource(i) {
  if (i === sourceIndex.value) return
  // 换源时尽量保留集数下标
  preferEpIndex.value = preferEpIndex.value || 0
  preferFrom.value = detail.value?.groups?.[groupIndex.value]?.from || preferFrom.value
  sourceIndex.value = i
  await loadCurrent()
}

async function runSpeed() {
  if (speeding.value || sources.value.length < 2) return
  speeding.value = true
  uni.showToast({ title: '正在跨源测速', icon: 'none' })
  try {
    const ranked = await rankSourcesBySpeed(sources.value, { epIndex: preferEpIndex.value || 0 })
    sources.value = ranked
    sourceIndex.value = 0
    const best = ranked[0]
    if (best?.detail) {
      detail.value = best.detail
      markSourceSuccess(best.sourceId)
      groupIndex.value = 0
      preferFrom.value = best.detail.groups?.[0]?.from || ''
    } else {
      await loadCurrent()
    }
    uni.showToast({
      title: best?.speedOk ? `最快：${best.sourceName} ${best.speedLabel}` : '测速完成，可手动换源',
      icon: 'none',
    })
  } catch (e) {
    uni.showToast({ title: e?.message || '测速失败', icon: 'none' })
  } finally {
    speeding.value = false
  }
}

function play(index) {
  const groups = detail.value.groups
  const group = groups[groupIndex.value]
  const s = activeSource.value
  const payload = {
    title: detail.value.name,
    pic: detail.value.pic || groupPic.value,
    sourceId: s.sourceId,
    sourceName: s.sourceName,
    sourceUrl: s.sourceUrl,
    vodId: s.vodId,
    from: group.from,
    groupIndex: groupIndex.value,
    index,
    position: index === preferEpIndex.value ? preferPosition.value : 0,
    episodes: group.episodes,
    // 同源全部线路 + 同名片其他源，播放失败时自动换
    allGroups: groups,
    siblingSources: sources.value,
    sourceIndex: sourceIndex.value,
  }
  uni.setStorageSync('player_payload', payload)
  uni.navigateTo({ url: '/pages/player' })
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: var(--bg, #0b0b0f);
  color: var(--text, #f5f5f5);
  padding: 24rpx;
  box-sizing: border-box;
}

.center {
  padding: 120rpx 24rpx;
  text-align: center;
  color: var(--text-muted, #9a93a3);
}

.head {
  display: flex;
  gap: 22rpx;
}

.cover {
  width: 200rpx;
  height: 280rpx;
  border-radius: 14rpx;
  background: #222;
  flex-shrink: 0;
}

.meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}

.name {
  font-size: 36rpx;
  font-weight: 700;
}

.line {
  font-size: 24rpx;
  color: var(--text-muted, #9a93a3);
}

.prog {
  font-size: 24rpx;
  color: var(--accent, #c4a574);
}

.plot {
  display: block;
  margin-top: 28rpx;
  font-size: 26rpx;
  line-height: 1.7;
  color: var(--text-muted, #c9c3d1);
}

.section {
  margin-top: 32rpx;
}

.label-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8rpx;
}

.speed-btn {
  font-size: 24rpx;
  color: var(--accent, #c4a574);
}

.spd {
  font-size: 20rpx;
  opacity: 0.75;
}

.label {
  display: block;
  margin-bottom: 14rpx;
  font-size: 26rpx;
  color: var(--text-muted, #c9c3d1);
}

.tabs {
  white-space: nowrap;
  margin-bottom: 20rpx;
}

.tab {
  display: inline-block;
  padding: 12rpx 24rpx;
  margin-right: 12rpx;
  border-radius: 999rpx;
  background: var(--bg-card, #18181f);
  color: var(--text-muted, #aaa);
  font-size: 24rpx;
}

.tab.on {
  background: var(--accent-bg, #3d2f24);
  color: var(--accent, #f0d9b5);
}

.eps {
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
}

.ep {
  min-width: 140rpx;
  text-align: center;
  padding: 16rpx 18rpx;
  border-radius: 12rpx;
  background: var(--bg-card, #16161d);
  font-size: 24rpx;
  color: var(--text, #eee);
}

.ep.on {
  outline: 2rpx solid var(--accent, #c4a574);
  color: var(--accent, #f0d9b5);
}
</style>
