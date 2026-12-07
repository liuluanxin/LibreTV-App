<template>
  <view class="page">
    <ArtPlayer v-if="playUrl" :prop="artCmd" @error="onError" />
    <view v-else class="player empty">选择频道开始播放</view>

    <view class="bar" v-if="current">
      <text class="title">{{ current.name }}</text>
      <text class="sub" v-if="epgNow">正在：{{ epgNow.title }}</text>
      <text class="sub" v-if="epgNext">接下来：{{ epgNext.title }}</text>
    </view>

    <view class="form">
      <input class="input" v-model="name" placeholder="直播源名称" />
      <input class="input" v-model="m3u" placeholder="M3U 地址" />
      <input class="input" v-model="epg" placeholder="节目单 XMLTV 地址（可选）" />
      <button size="mini" type="primary" @click="addSource">添加直播源</button>
    </view>

    <scroll-view scroll-x class="groups" v-if="groups.length">
      <text
        v-for="g in groups"
        :key="g"
        class="chip"
        :class="{ on: g === group }"
        @click="group = g"
      >{{ g }}</text>
    </scroll-view>

    <view
      v-for="ch in shown"
      :key="ch.url + ch.name"
      class="row"
      @click="play(ch)"
    >
      <text class="name">{{ ch.name }}</text>
      <text class="sub">{{ ch.group }}</text>
    </view>
    <view v-if="!sources.length" class="hint">还没有直播源。填入公开 M3U 地址后即可看频道和节目单。</view>
  </view>
</template>

<script setup>
import { ref, computed, nextTick } from 'vue'
import { onShow, onUnload } from '@dcloudio/uni-app'
import ArtPlayer from '../components/ArtPlayer.vue'
import {
  loadLiveSources,
  saveLiveSources,
  loadPlaylist,
  loadEpg,
  currentProgramme,
} from '../utils/live.js'

const sources = ref([])
const channels = ref([])
const group = ref('全部')
const name = ref('')
const m3u = ref('')
const epg = ref('')
const playUrl = ref('')
const artCmd = ref(null)
const artSeq = ref(0)
const current = ref(null)
const epgMap = ref({})
const epgNow = ref(null)
const epgNext = ref(null)

const groups = computed(() => ['全部', ...new Set(channels.value.map((c) => c.group))])
const shown = computed(() =>
  group.value === '全部' ? channels.value : channels.value.filter((c) => c.group === group.value),
)

onShow(() => {
  sources.value = loadLiveSources()
  if (sources.value[0] && !channels.value.length) openSource(sources.value[0])
})

function addSource() {
  const url = m3u.value.trim()
  if (!url) {
    uni.showToast({ title: '请填写 M3U 地址', icon: 'none' })
    return
  }
  const item = {
    id: `${Date.now()}`,
    name: name.value.trim() || '直播源',
    url,
    epg: epg.value.trim(),
  }
  sources.value = [item, ...sources.value]
  saveLiveSources(sources.value)
  name.value = ''
  m3u.value = ''
  epg.value = ''
  openSource(item)
}

async function openSource(item) {
  uni.showLoading({ title: '加载频道' })
  try {
    channels.value = await loadPlaylist(item.url)
    group.value = '全部'
    epgMap.value = item.epg ? await loadEpg(item.epg).catch(() => ({})) : {}
  } catch (e) {
    uni.showToast({ title: e?.message || '直播源加载失败', icon: 'none' })
  } finally {
    uni.hideLoading()
  }
}

function sendArt(url) {
  artSeq.value += 1
  artCmd.value = {
    seq: artSeq.value,
    type: 'load',
    url,
    live: true,
    force: true,
    rate: 1,
    adFilter: false,
    segCache: false,
  }
}

function onError() {
  uni.showToast({ title: '直播播放失败', icon: 'none' })
}

onUnload(() => {
  artSeq.value += 1
  artCmd.value = { seq: artSeq.value, type: 'destroy' }
})

async function play(ch) {
  current.value = ch
  const prog = currentProgramme(epgMap.value, ch.tvgId)
  epgNow.value = prog.now
  epgNext.value = prog.next
  playUrl.value = ch.url
  await nextTick()
  sendArt(ch.url)
}
</script>

<style scoped>
.page { min-height: 100vh; background: var(--bg, #0b0b0f); color: var(--text, #fff); }
.player { width: 100%; height: 422rpx; background: #000; }
.empty { display: flex; align-items: center; justify-content: center; color: var(--text-muted, #888); }
.bar, .form { padding: 20rpx 24rpx; }
.title { display: block; font-size: 32rpx; font-weight: 600; }
.sub { display: block; margin-top: 6rpx; color: var(--text-muted, #9a93a3); font-size: 24rpx; }
.input {
  height: 72rpx; margin-bottom: 12rpx; padding: 0 16rpx;
  background: var(--bg-card, #16161d); color: var(--text, #fff); border-radius: 12rpx; font-size: 26rpx;
}
.groups { white-space: nowrap; padding: 0 24rpx 12rpx; }
.chip, .row { display: inline-block; }
.chip {
  padding: 10rpx 18rpx; margin-right: 10rpx; border-radius: 999rpx;
  background: var(--bg-card, #18181f); color: var(--text-muted, #aaa); font-size: 24rpx;
}
.chip.on { color: var(--accent, #f0d9b5); background: var(--accent-bg, #3d2f24); }
.row { display: flex; flex-direction: column; padding: 18rpx 24rpx; border-bottom: 1rpx solid var(--border, rgba(255,255,255,.06)); }
.name { font-size: 28rpx; }
.hint { padding: 40rpx 24rpx; color: var(--text-muted, #8b8494); font-size: 26rpx; }
</style>
