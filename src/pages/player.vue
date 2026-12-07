<template>
  <view class="page">
    <video
      v-if="src"
      :id="videoId"
      class="player"
      :src="src"
      controls
      autoplay
      show-fullscreen-btn
      show-play-btn
      enable-play-gesture
      object-fit="contain"
      @timeupdate="onTimeUpdate"
      @loadedmetadata="onLoaded"
      @ended="onEnded"
      @error="onError"
    />
    <view v-else class="center">没有可播放地址</view>

    <view class="bar">
      <text class="title">{{ title }}</text>
      <text class="sub">{{ sourceName }} · {{ from }} · {{ currentName }}</text>
    </view>

    <view class="switch-row">
      <text class="switch-label">自动连播下一集</text>
      <switch :checked="autoNext" color="#c4a574" @change="onAutoNextChange" />
    </view>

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
import { ref, computed, getCurrentInstance } from 'vue'
import { onLoad, onUnload, onHide } from '@dcloudio/uni-app'
import { loadPlayerSettings, savePlayerSettings, saveProgress } from '../utils/history.js'

const videoId = 'vodPlayer'
const title = ref('')
const pic = ref('')
const sourceId = ref('')
const sourceName = ref('')
const sourceUrl = ref('')
const vodId = ref('')
const from = ref('')
const episodes = ref([])
const index = ref(0)
const autoNext = ref(true)
const position = ref(0)
const duration = ref(0)
const resumeTo = ref(0)
const seekDone = ref(false)
let lastPersistAt = 0

const instance = getCurrentInstance()

const src = computed(() => episodes.value[index.value]?.url || '')
const currentName = computed(() => episodes.value[index.value]?.name || '')

onLoad(() => {
  const settings = loadPlayerSettings()
  autoNext.value = settings.autoNext !== false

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
  index.value = Number(payload.index) || 0
  resumeTo.value = Number(payload.position) || 0
  seekDone.value = false
})

onHide(() => persist())
onUnload(() => persist())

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

function getCtx() {
  return uni.createVideoContext(videoId, instance?.proxy)
}

function onLoaded(e) {
  duration.value = Number(e?.detail?.duration) || duration.value
  if (!seekDone.value && resumeTo.value > 15) {
    seekDone.value = true
    try {
      getCtx()?.seek(resumeTo.value)
    } catch (_) {}
  }
}

function onTimeUpdate(e) {
  position.value = Number(e?.detail?.currentTime) || 0
  duration.value = Number(e?.detail?.duration) || duration.value
  const now = Date.now()
  if (now - lastPersistAt > 5000) {
    lastPersistAt = now
    persist()
  }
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
}

function onAutoNextChange(e) {
  autoNext.value = !!(e?.detail?.value)
  savePlayerSettings({ autoNext: autoNext.value })
}

function onError() {
  uni.showToast({ title: '播放失败，可换线路或源', icon: 'none' })
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: #000;
  color: #fff;
}

.player {
  width: 100%;
  height: 422rpx;
  background: #000;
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
  padding: 8rpx 24rpx 40rpx;
}
</style>
