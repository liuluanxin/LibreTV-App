<template>
  <view class="page">
    <view v-if="loading && !detail" class="center">加载中…</view>
    <view v-else-if="error && !detail" class="center">{{ error }}</view>
    <template v-else-if="detail || sources.length">
      <view class="card head-card">
        <view class="head">
          <view class="cover-wrap">
            <image class="cover" :src="detail?.pic || groupPic" mode="aspectFill" />
            <text v-if="sources.length > 1" class="src-badge">{{ sources.length }} 源</text>
          </view>
          <view class="meta">
            <text class="name">{{ detail?.name || titleName }}</text>
            <view class="tags" v-if="detail">
              <text v-if="detail.type" class="tag type">{{ detail.type }}</text>
              <text v-if="detail.year" class="tag year">{{ detail.year }}</text>
            </view>
            <text class="line">{{ detail?.remarks || activeSource?.remarks || '更新中' }}</text>
            <text v-if="progressText" class="prog">{{ progressText }}</text>
          </view>
        </view>

        <view v-if="sources.length > 1" class="src-toggle" @click="panelOpen = !panelOpen">
          <text class="src-toggle-left">{{ sources.length }} 个来源</text>
          <view class="src-toggle-right">
            <text v-if="bestQuality" class="q-pill value">{{ bestQuality }}</text>
            <text class="chev">{{ panelOpen ? '▴' : '▾' }}</text>
          </view>
        </view>
      </view>

      <view v-if="sources.length > 1 && panelOpen" class="card select-card">
        <view class="label-row">
          <text class="label">选择来源</text>
          <text class="summary">{{ summaryText }}</text>
        </view>
        <view
          v-for="(s, i) in sources"
          :key="s.sourceId + '-' + s.vodId"
          class="src-row"
          :class="{ on: i === sourceIndex, best: i === bestIndex }"
          @click="onPickSource(i)"
        >
          <view class="src-main">
            <text class="src-name">{{ s.sourceName }}</text>
            <text
              v-if="badgeOf(s)"
              class="q-pill"
              :class="badgeOf(s).kind"
              @click.stop="onRetryBadge(i, s)"
            >{{ badgeText(s) }}</text>
            <text v-if="s.remarks" class="src-remarks">{{ s.remarks }}</text>
          </view>
          <view class="play-ico" @click.stop="playFromSource(i)">▶</view>
        </view>
        <view class="probe-row">
          <text class="speed-btn" @click="runProbe(true)">{{ speeding ? `探测中 ${probeDone}/${sources.length}` : '重新探测' }}</text>
        </view>
      </view>

      <view v-if="detail?.content" class="plot">{{ detail.content }}</view>

      <view v-if="detail?.groups?.length" class="section">
        <text class="label">线路 · {{ activeSource?.sourceName }}</text>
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
      <view v-else-if="detail && !loading" class="center">该资源没有可播放地址</view>
      <view v-else-if="loading" class="center soft">加载线路…</view>
    </template>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { fetchDetail, sortSources } from '../utils/cms.js'
import { getProgress } from '../utils/history.js'
import { markSourceSuccess, markSourceFailure } from '../utils/health.js'
import { rankSourcesForSelect, sourceSelectSummary } from '../utils/speed.js'
import { describeQualityBadge } from '../utils/quality.js'

const loading = ref(true)
const error = ref('')
const detail = ref(null)
const sources = ref([])
const sourceIndex = ref(0)
const groupIndex = ref(0)
const speeding = ref(false)
const probeDone = ref(0)
const panelOpen = ref(true)
const groupPic = ref('')
const preferEpIndex = ref(0)
const preferFrom = ref('')
const preferPosition = ref(0)
const titleName = ref('')
const autoProbed = ref(false)

const activeSource = computed(() => sources.value[sourceIndex.value])
const currentEps = computed(() => detail.value?.groups?.[groupIndex.value]?.episodes || [])
const highlightEp = computed(() => preferEpIndex.value)

const summary = computed(() => sourceSelectSummary(sources.value))
const bestQuality = computed(() => summary.value.best || '')
const bestIndex = computed(() => {
  const h = summary.value.bestHeight || 0
  if (!h) return -1
  return sources.value.findIndex((s) => (s.quality?.height || 0) === h)
})
const summaryText = computed(() => {
  if (speeding.value) return `探测中 ${probeDone.value}/${sources.value.length}`
  return summary.value.text || `${sources.value.length} 个来源`
})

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

function badgeOf(s) {
  if (speeding.value && !s.quality) return describeQualityBadge(null, true)
  return s.qualityBadge || describeQualityBadge(s.quality, false)
}

function badgeText(s) {
  const b = badgeOf(s)
  if (!b) return ''
  if (b.kind === 'failed') return b.reason ? `未测到·${b.reason}` : '未测到'
  return b.label || ''
}

onLoad(async (query) => {
  const group = uni.getStorageSync('detail_group')
  if (!group?.sources?.length) {
    error.value = '缺少影片信息'
    loading.value = false
    return
  }

  sources.value = sortSources(group.sources).map((s) => ({
    ...s,
    remarks: compactFromGroup(s, group),
  }))
  groupPic.value = group.pic || ''
  titleName.value = group.name || ''
  preferFrom.value = group.preferFrom || ''
  preferEpIndex.value = Number(group.preferEpIndex) || 0
  preferPosition.value = Number(group.preferPosition) || 0
  sourceIndex.value = 0
  panelOpen.value = sources.value.length > 1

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
  if (sources.value.length > 1 && !autoProbed.value) {
    autoProbed.value = true
    runProbe(false)
  }
})

function compactFromGroup(s, group) {
  return s.remarks || group.remarks || ''
}

async function loadCurrent() {
  const s = activeSource.value
  if (!s) return
  loading.value = true
  error.value = ''
  try {
    if (s.detail?.groups?.length) {
      detail.value = s.detail
      markSourceSuccess(s.sourceId)
    } else {
      const d = await fetchDetail(s.sourceUrl, s.vodId)
      detail.value = d
      markSourceSuccess(s.sourceId)
      sources.value[sourceIndex.value] = {
        ...sources.value[sourceIndex.value],
        detail: d,
        remarks: s.remarks || d.remarks || d.type || '',
      }
    }
    let gi = 0
    if (preferFrom.value) {
      const found = detail.value.groups.findIndex((g) => g.from === preferFrom.value)
      if (found >= 0) gi = found
    }
    groupIndex.value = gi
    const eps = detail.value.groups[gi]?.episodes || []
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
  if (i === sourceIndex.value) {
    if (!detail.value) await loadCurrent()
    return
  }
  preferEpIndex.value = preferEpIndex.value || 0
  preferFrom.value = detail.value?.groups?.[groupIndex.value]?.from || preferFrom.value
  sourceIndex.value = i
  await loadCurrent()
}

async function onPickSource(i) {
  await switchSource(i)
}

async function playFromSource(i) {
  await switchSource(i)
  if (!detail.value?.groups?.length) {
    uni.showToast({ title: '该源暂无剧集', icon: 'none' })
    return
  }
  play(preferEpIndex.value || 0)
}

async function runProbe(manual) {
  if (speeding.value || sources.value.length < 2) return
  speeding.value = true
  probeDone.value = 0
  if (manual) uni.showToast({ title: '正在探测画质', icon: 'none' })
  try {
    const currentKey = `${activeSource.value?.sourceId}:${activeSource.value?.vodId}`
    const ranked = await rankSourcesForSelect(sources.value, {
      epIndex: preferEpIndex.value || 0,
      preferQuality: true,
      onProgress: () => { probeDone.value += 1 },
    })
    sources.value = ranked
    const keep = ranked.findIndex((s) => `${s.sourceId}:${s.vodId}` === currentKey)
    // 自动探测时切到最高画质；手动重测尽量保留当前源
    sourceIndex.value = manual && keep >= 0 ? keep : 0
    const best = ranked[sourceIndex.value]
    if (best?.detail) {
      detail.value = best.detail
      markSourceSuccess(best.sourceId)
      groupIndex.value = 0
      preferFrom.value = best.detail.groups?.[0]?.from || ''
    } else {
      await loadCurrent()
    }
    if (manual) {
      uni.showToast({
        title: summary.value.best ? `最高 ${summary.value.best}` : '探测完成',
        icon: 'none',
      })
    }
  } catch (e) {
    uni.showToast({ title: e?.message || '探测失败', icon: 'none' })
  } finally {
    speeding.value = false
  }
}

async function onRetryBadge(i, s) {
  const b = badgeOf(s)
  if (!b?.retryable) return
  await switchSource(i)
  // 单源重试：局部再跑一遍全量探测成本高，直接触发重新探测
  runProbe(true)
}

function play(index) {
  const groups = detail.value?.groups
  if (!groups?.length) return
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

.center.soft {
  padding: 40rpx 24rpx;
}

.card {
  background: var(--bg-card, #18181f);
  border-radius: 20rpx;
  border: 1rpx solid var(--border, rgba(255, 255, 255, 0.08));
  padding: 20rpx;
  margin-bottom: 20rpx;
}

.head {
  display: flex;
  gap: 22rpx;
}

.cover-wrap {
  position: relative;
  flex-shrink: 0;
}

.cover {
  width: 200rpx;
  height: 280rpx;
  border-radius: 14rpx;
  background: #222;
  display: block;
}

.src-badge {
  position: absolute;
  left: 10rpx;
  top: 10rpx;
  padding: 4rpx 12rpx;
  border-radius: 8rpx;
  background: rgba(37, 99, 235, 0.92);
  color: #fff;
  font-size: 20rpx;
}

.meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  min-width: 0;
}

.name {
  font-size: 36rpx;
  font-weight: 700;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
}

.tag {
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
  font-size: 22rpx;
}

.tag.type {
  background: rgba(99, 102, 241, 0.18);
  color: #818cf8;
}

.tag.year {
  background: rgba(236, 72, 153, 0.14);
  color: #f472b6;
}

.line {
  font-size: 24rpx;
  color: var(--text-muted, #9a93a3);
}

.prog {
  font-size: 24rpx;
  color: var(--accent, #c4a574);
}

.src-toggle {
  margin-top: 18rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid var(--border, rgba(255, 255, 255, 0.08));
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.src-toggle-left {
  font-size: 26rpx;
  color: var(--text-muted, #9a93a3);
}

.src-toggle-right {
  display: flex;
  align-items: center;
  gap: 10rpx;
}

.chev {
  font-size: 22rpx;
  color: var(--text-muted, #9a93a3);
}

.select-card .label-row {
  margin-bottom: 12rpx;
}

.label-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.label {
  display: block;
  margin-bottom: 14rpx;
  font-size: 26rpx;
  color: var(--text-muted, #c9c3d1);
}

.select-card .label {
  margin-bottom: 0;
  font-weight: 600;
  color: var(--text, #f5f5f5);
}

.summary {
  font-size: 22rpx;
  color: var(--text-muted, #9a93a3);
}

.src-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
  padding: 18rpx 16rpx;
  margin-bottom: 12rpx;
  border-radius: 14rpx;
  background: var(--bg-soft, #14141a);
  border: 1rpx solid var(--border, rgba(255, 255, 255, 0.06));
}

.src-row.best,
.src-row.on {
  background: rgba(59, 130, 246, 0.12);
  border-color: rgba(59, 130, 246, 0.55);
}

.src-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10rpx;
}

.src-name {
  font-size: 28rpx;
  font-weight: 600;
}

.src-remarks {
  font-size: 22rpx;
  color: var(--text-muted, #9a93a3);
}

.q-pill {
  display: inline-block;
  padding: 2rpx 12rpx;
  border-radius: 999rpx;
  font-size: 20rpx;
  line-height: 1.5;
}

.q-pill.value {
  background: rgba(59, 130, 246, 0.16);
  color: #60a5fa;
}

.q-pill.failed {
  background: rgba(249, 115, 22, 0.18);
  color: #fb923c;
}

.q-pill.loading {
  background: rgba(148, 163, 184, 0.18);
  color: #94a3b8;
}

.q-pill.unknown {
  display: none;
}

.play-ico {
  width: 56rpx;
  height: 56rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #60a5fa;
  font-size: 24rpx;
  background: rgba(59, 130, 246, 0.12);
  flex-shrink: 0;
}

.probe-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 4rpx;
}

.speed-btn {
  font-size: 24rpx;
  color: var(--accent, #c4a574);
}

.plot {
  display: block;
  margin: 8rpx 4rpx 20rpx;
  font-size: 26rpx;
  line-height: 1.7;
  color: var(--text-muted, #c9c3d1);
}

.section {
  margin-top: 12rpx;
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
