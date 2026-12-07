<template>
  <view class="page">
    <ArtPlayer
      v-if="src"
      :prop="artCmd"
      @time="onTimeUpdate"
      @ended="onEnded"
      @ready="onLoaded"
      @error="onError"
      @boost="onBoost"
      @rate="onPlayerRate"
    />
    <view v-else class="center">没有可播放地址</view>
    <view v-if="boosting" class="boost-bar">3x 播放中</view>

    <view class="bar">
      <text class="title">{{ title }}</text>
      <text class="sub">{{ sourceName }} · {{ from }} · {{ currentName }}</text>
      <text class="hint">按住画面 3 倍速。播放器内：空格播放，←→ 5 秒，↑↓ 音量，F 全屏；页面：Alt+←→ 换集，Shift+I/S/E/O 标记跳过</text>
    </view>

    <view class="switch-row">
      <text class="switch-label">倍速</text>
      <scroll-view scroll-x class="rates">
        <text
          v-for="r in RATES"
          :key="r"
          class="ep"
          :class="{ on: chosenRate === r }"
          @click="pickRate(r)"
        >{{ r }}x</text>
      </scroll-view>
    </view>

    <view class="switch-row">
      <text class="switch-label">自动连播</text>
      <switch :checked="autoNext" color="#c4a574" @change="onAutoNextChange" />
    </view>
    <view class="switch-row">
      <text class="switch-label">自动跳过片头/中段/片尾</text>
      <switch :checked="autoSkip" color="#c4a574" @change="onAutoSkip" />
    </view>
    <view class="switch-row">
      <text class="switch-label">广告分片过滤</text>
      <switch :checked="adFilter" color="#c4a574" @change="onAdFilter" />
    </view>
    <view class="switch-row">
      <text class="switch-label">分片缓存</text>
      <switch :checked="segCache" color="#c4a574" @change="onSegCache" />
    </view>

    <view class="actions wrap">
      <button size="mini" @click="markIntro">片头结束 Shift+I</button>
      <button size="mini" @click="markMidStart">中段起 Shift+S</button>
      <button size="mini" @click="markMidEnd">中段止 Shift+E</button>
      <button size="mini" @click="markOutro">片尾开始 Shift+O</button>
      <button size="mini" @click="markAd">标记广告</button>
      <button size="mini" :loading="downloading" @click="onDownload">下载本集</button>
      <button size="mini" @click="onClearCache">清理分片缓存</button>
    </view>
    <text v-if="skipText" class="hint pad">{{ skipText }}</text>

    <scroll-view scroll-x class="eps">
      <text
        v-for="(ep, i) in episodes"
        :key="ep.url + i"
        class="ep"
        :class="{ on: i === index }"
        @click="switchEp(i)"
      >{{ ep.name }}</text>
    </scroll-view>

    <view class="actions">
      <button size="mini" :disabled="index <= 0" @click="switchEp(index - 1)">上一集</button>
      <button size="mini" :disabled="index >= episodes.length - 1" @click="switchEp(index + 1)">下一集</button>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { onLoad, onUnload, onHide } from '@dcloudio/uni-app'
import ArtPlayer from '../components/ArtPlayer.vue'
import { loadPlayerSettings, savePlayerSettings, saveProgress } from '../utils/history.js'
import { loadMarks, saveMarks, loadPrefs, savePrefs } from '../utils/skip-marks.js'
import { clearSegCache } from '../utils/player-engine.js'
import { downloadEpisode } from '../utils/episode-download.js'
import { altEpisodeUrls, fetchDetail } from '../utils/cms.js'
import { markSourceFailure, markSourceSuccess } from '../utils/health.js'

const title = ref('')
const pic = ref('')
const sourceId = ref('')
const sourceName = ref('')
const sourceUrl = ref('')
const vodId = ref('')
const from = ref('')
const episodes = ref([])
const allGroups = ref([])
const groupIndex = ref(0)
const altList = ref([])
const altCursor = ref(0)
const siblingSources = ref([])
const sourcePos = ref(0)
const switchingSource = ref(false)
const index = ref(0)
const autoNext = ref(true)
const position = ref(0)
const duration = ref(0)
const resumeTo = ref(0)
const seekDone = ref(false)
const rate = ref(1)
const chosenRate = ref(1)
const boosting = ref(false)
const autoSkip = ref(true)
const adFilter = ref(true)
const segCache = ref(true)
const marks = ref({ introEnd: null, midStart: null, midEnd: null, outroStart: null, ads: [] })
const artCmd = ref(null)
const artSeq = ref(0)
const downloading = ref(false)
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]
let lastPersistAt = 0
let userSeekUntil = 0
let lastSkipAt = 0

const src = computed(() => episodes.value[index.value]?.url || '')
const currentName = computed(() => episodes.value[index.value]?.name || '')
const skipText = computed(() => {
  const m = marks.value
  const bits = []
  if (m.introEnd) bits.push(`片头至 ${fmt(m.introEnd)}`)
  if (m.midStart != null && m.midEnd != null) bits.push(`中段 ${fmt(m.midStart)}-${fmt(m.midEnd)}`)
  if (m.outroStart) bits.push(`片尾从 ${fmt(m.outroStart)}`)
  const ads = (m.ads || []).filter((a) => a.ep === index.value).length
  if (ads) bits.push(`本集广告 ${ads} 段`)
  return bits.join(' · ')
})

function fmt(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

onLoad(() => {
  const settings = loadPlayerSettings()
  autoNext.value = settings.autoNext !== false
  const prefs = loadPrefs()
  chosenRate.value = prefs.rate
  rate.value = prefs.rate
  adFilter.value = prefs.adFilter
  segCache.value = prefs.segCache
  autoSkip.value = prefs.autoSkip
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKey)

  const payload = uni.getStorageSync('player_payload')
  if (!payload || !payload.episodes?.length) return
  title.value = payload.title || ''
  pic.value = payload.pic || ''
  sourceId.value = payload.sourceId || ''
  sourceName.value = payload.sourceName || payload.source || ''
  sourceUrl.value = payload.sourceUrl || ''
  vodId.value = payload.vodId || ''
  from.value = payload.from || ''
  episodes.value = payload.episodes
  allGroups.value = Array.isArray(payload.allGroups) ? payload.allGroups : []
  groupIndex.value = Number(payload.groupIndex) || 0
  siblingSources.value = Array.isArray(payload.siblingSources) ? payload.siblingSources : []
  sourcePos.value = Number(payload.sourceIndex) || 0
  index.value = Number(payload.index) || 0
  resumeTo.value = Number(payload.position) || 0
  seekDone.value = false
  marks.value = loadMarks(title.value)
  refreshAlts()
})

function refreshAlts() {
  if (allGroups.value.length) {
    altList.value = altEpisodeUrls(allGroups.value, groupIndex.value, index.value)
  } else {
    const url = episodes.value[index.value]?.url
    altList.value = url ? [{ from: from.value, url, name: episodes.value[index.value]?.name }] : []
  }
  altCursor.value = 0
}

watch(src, async (url) => {
  if (!url) return
  await nextTick()
  sendArt({ type: 'load', url, force: true })
}, { flush: 'post' })

onHide(() => persist())
onUnload(() => {
  persist()
  sendArt({ type: 'destroy' })
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKey)
})

function persist() {
  if (!title.value) return
  saveProgress({
    title: title.value,
    pic: pic.value,
    sourceId: sourceId.value,
    sourceName: sourceName.value,
    sourceUrl: sourceUrl.value,
    vodId: vodId.value,
    from: from.value,
    epIndex: index.value,
    epName: currentName.value,
    position: position.value,
    duration: duration.value,
  })
}

function sendArt(partial) {
  artSeq.value += 1
  artCmd.value = {
    seq: artSeq.value,
    url: src.value,
    rate: chosenRate.value,
    adFilter: adFilter.value,
    segCache: segCache.value,
    ...partial,
  }
}

function applyRate(next) {
  rate.value = next
  sendArt({ type: 'rate', rate: next })
}

function pickRate(r) {
  chosenRate.value = r
  savePrefs({ rate: r })
  if (!boosting.value) applyRate(r)
}

function onBoost(e) {
  boosting.value = !!e?.on
}

function onPlayerRate(e) {
  const r = Number(e?.rate)
  if (!r || boosting.value) return
  chosenRate.value = r
  rate.value = r
  savePrefs({ rate: r })
}

function rememberMarks() {
  saveMarks(title.value, marks.value)
}

function markIntro() {
  marks.value = { ...marks.value, introEnd: position.value }
  rememberMarks()
}
function markMidStart() {
  marks.value = { ...marks.value, midStart: position.value }
  rememberMarks()
}
function markMidEnd() {
  marks.value = { ...marks.value, midEnd: position.value }
  rememberMarks()
}
function markOutro() {
  marks.value = { ...marks.value, outroStart: position.value }
  rememberMarks()
}
function markAd() {
  const start = Math.max(0, position.value - 1)
  const end = position.value + 15
  const ads = [...(marks.value.ads || []), { ep: index.value, start, end }]
  marks.value = { ...marks.value, ads }
  rememberMarks()
  seekTo(end)
  uni.showToast({ title: '已标记并跳过', icon: 'none' })
}

function seekTo(t) {
  userSeekUntil = Date.now() + 1200
  sendArt({ type: 'seek', time: t })
}

function maybeSkip(t) {
  if (!autoSkip.value || Date.now() < userSeekUntil) return
  if (Date.now() - lastSkipAt < 800) return
  const m = marks.value
  if (m.introEnd && t > 0.4 && t < m.introEnd - 0.6) {
    lastSkipAt = Date.now()
    seekTo(m.introEnd)
    return
  }
  if (m.midStart != null && m.midEnd != null && t >= m.midStart && t < m.midEnd - 0.4) {
    lastSkipAt = Date.now()
    seekTo(m.midEnd)
    return
  }
  const ad = (m.ads || []).find((a) => a.ep === index.value && t >= a.start && t < a.end - 0.3)
  if (ad) {
    lastSkipAt = Date.now()
    seekTo(ad.end)
    return
  }
  if (m.outroStart && duration.value > 30 && t >= m.outroStart && t < duration.value - 1) {
    lastSkipAt = Date.now()
    onEnded()
  }
}

function onKey(e) {
  const tag = (e.target && e.target.tagName) || ''
  if (tag === 'INPUT' || tag === 'TEXTAREA') return
  if (e.altKey && e.key === 'ArrowLeft') switchEp(index.value - 1)
  else if (e.altKey && e.key === 'ArrowRight') switchEp(index.value + 1)
  else if (e.shiftKey && (e.key === 'I' || e.key === 'i')) markIntro()
  else if (e.shiftKey && (e.key === 'O' || e.key === 'o')) markOutro()
  else if (e.shiftKey && (e.key === 'S' || e.key === 's')) markMidStart()
  else if (e.shiftKey && (e.key === 'E' || e.key === 'e')) markMidEnd()
}

function onLoaded(e) {
  duration.value = Number(e?.duration) || duration.value
  if (!seekDone.value && resumeTo.value > 15) {
    seekDone.value = true
    seekTo(resumeTo.value)
  }
}

function onTimeUpdate(e) {
  position.value = Number(e?.currentTime) || 0
  duration.value = Number(e?.duration) || duration.value
  const now = Date.now()
  if (now - lastPersistAt > 5000) {
    lastPersistAt = now
    persist()
  }
  maybeSkip(position.value)
}

function onEnded() {
  persist()
  if (!autoNext.value) return
  if (index.value < episodes.value.length - 1) {
    switchEp(index.value + 1)
    uni.showToast({ title: '自动播放下一集', icon: 'none' })
  }
}

function switchEp(i) {
  if (i < 0 || i >= episodes.value.length) return
  persist()
  index.value = i
  resumeTo.value = 0
  seekDone.value = true
  position.value = 0
  refreshAlts()
}

function applyEpisodeUrl(url, lineFrom, epName) {
  from.value = lineFrom || from.value
  const eps = episodes.value.slice()
  const cur = { ...(eps[index.value] || {}), url, name: epName || eps[index.value]?.name }
  eps[index.value] = cur
  episodes.value = eps
}

function tryNextAlt(reason) {
  if (altCursor.value + 1 < altList.value.length) {
    altCursor.value += 1
    const next = altList.value[altCursor.value]
    if (!next?.url) return tryNextAlt(reason)
    applyEpisodeUrl(next.url, next.from, next.name)
    uni.showToast({ title: `已切换线路：${next.from || '备用'}`, icon: 'none' })
    return true
  }
  // 同源线路用尽，换同名片的其他源
  tryNextSource(reason)
  return true
}

async function tryNextSource(reason) {
  if (switchingSource.value) return
  const list = siblingSources.value
  if (!list.length) {
    uni.showToast({ title: reason || '播放失败，可换线路或源', icon: 'none' })
    return
  }
  const start = sourcePos.value
  let nextPos = start
  for (let n = 0; n < list.length - 1; n++) {
    nextPos = (nextPos + 1) % list.length
    const s = list[nextPos]
    if (!s?.sourceUrl || !s?.vodId) continue
    if (s.sourceUrl === sourceUrl.value && s.vodId === vodId.value) continue
    switchingSource.value = true
    uni.showToast({ title: `改用源：${s.sourceName || '备用'}`, icon: 'none' })
    try {
      const d = await fetchDetail(s.sourceUrl, s.vodId)
      markSourceSuccess(s.sourceId)
      const groups = d.groups || []
      if (!groups.length) throw new Error('该源无播放地址')
      const epIdx = Math.min(index.value, (groups[0].episodes?.length || 1) - 1)
      sourcePos.value = nextPos
      sourceId.value = s.sourceId
      sourceName.value = s.sourceName
      sourceUrl.value = s.sourceUrl
      vodId.value = s.vodId
      pic.value = d.pic || pic.value
      allGroups.value = groups
      groupIndex.value = 0
      episodes.value = groups[0].episodes || []
      index.value = Math.max(0, epIdx)
      from.value = groups[0].from || ''
      refreshAlts()
      // refreshAlts 后当前 url 可能与旧 url 相同结构，强制重载由 watch 触发
      await nextTick()
      if (src.value) sendArt({ type: 'load', url: src.value, force: true })
      return
    } catch (e) {
      markSourceFailure(s.sourceId, e?.message || '换源失败')
    } finally {
      switchingSource.value = false
    }
  }
  uni.showToast({ title: reason || '所有源都播不了，换一部或稍后再试', icon: 'none' })
}

function onAutoNextChange(e) {
  autoNext.value = !!(e?.detail?.value)
  savePlayerSettings({ autoNext: autoNext.value })
}

function onAutoSkip(e) {
  autoSkip.value = !!(e?.detail?.value)
  savePrefs({ autoSkip: autoSkip.value })
}
function onAdFilter(e) {
  adFilter.value = !!(e?.detail?.value)
  savePrefs({ adFilter: adFilter.value })
  if (src.value) sendArt({ type: 'load', url: src.value, force: true })
}
function onSegCache(e) {
  segCache.value = !!(e?.detail?.value)
  savePrefs({ segCache: segCache.value })
  if (src.value) sendArt({ type: 'load', url: src.value, force: true })
}

async function onDownload() {
  if (!src.value || downloading.value) return
  downloading.value = true
  try {
    await downloadEpisode(src.value, `${title.value || 'video'}-${currentName.value}`, (i, n) => {
      if (i === 1 || i === n || i % 10 === 0) {
        uni.showToast({ title: `下载 ${i}/${n}`, icon: 'none' })
      }
    })
    uni.showToast({ title: '已开始保存', icon: 'none' })
  } catch (err) {
    uni.showToast({ title: err?.message || '下载失败', icon: 'none' })
  } finally {
    downloading.value = false
  }
}

async function onClearCache() {
  await clearSegCache()
  uni.showToast({ title: '已清理分片缓存', icon: 'none' })
}

function onError(e) {
  tryNextAlt(e?.message || '播放失败')
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: #000;
  color: #fff;
}

.boost-bar {
  text-align: center;
  font-size: 24rpx;
  color: #f0d9b5;
  padding: 8rpx 0;
}

.center {
  height: 422rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #888;
}

.bar {
  padding: 24rpx 28rpx 8rpx;
}

.title {
  display: block;
  font-size: 32rpx;
  font-weight: 600;
}

.sub {
  display: block;
  margin-top: 8rpx;
  font-size: 24rpx;
  color: #9a93a3;
}

.hint {
  display: block;
  margin-top: 8rpx;
  font-size: 22rpx;
  color: #6f6878;
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8rpx 28rpx 8rpx;
}

.switch-label {
  font-size: 26rpx;
  color: #ccc;
}

.eps {
  white-space: nowrap;
  padding: 16rpx 24rpx;
}

.ep {
  display: inline-block;
  padding: 12rpx 22rpx;
  margin-right: 12rpx;
  border-radius: 10rpx;
  background: #1a1a1f;
  font-size: 24rpx;
  color: #ccc;
}

.ep.on {
  background: #3d2f24;
  color: #f0d9b5;
}

.actions {
  display: flex;
  gap: 20rpx;
  padding: 8rpx 24rpx 12rpx;
}

.actions.wrap {
  flex-wrap: wrap;
}

.rates {
  white-space: nowrap;
  width: 460rpx;
}

.pad {
  padding: 0 28rpx 28rpx;
}
</style>
