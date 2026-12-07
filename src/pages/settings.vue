<template>
  <view class="page">
    <view class="block">
      <text class="block-title">外观</text>
      <view class="row plain">
        <text class="name">亮暗主题</text>
        <text class="theme-btn" @click="onToggleTheme">{{ theme === 'light' ? '浅色 · 点此切换' : '深色 · 点此切换' }}</text>
      </view>
    </view>

    <view class="block">
      <text class="block-title">首页推荐</text>
      <scroll-view scroll-x class="chips">
        <text
          v-for="r in recommendOptions"
          :key="r.id"
          class="chip"
          :class="{ on: recommend === r.id }"
          @click="pickRecommend(r.id)"
        >{{ r.name }}</text>
      </scroll-view>
      <text class="tip soft">与网页版一致可选 CMS 分类 / 豆瓣 / Bangumi / 榜单。H5 可「添加到主屏幕」使用 PWA。</text>
    </view>

    <text class="tip">
      开启的源会参与搜索。连续失败会被自动停用（30 分钟 → 24 小时 → 长期），可点「恢复」。
    </text>

    <view class="actions-top">
      <button size="mini" class="mini" @click="restoreAll">全部恢复健康状态</button>
    </view>

    <view v-for="(s, i) in list" :key="s.id" class="row">
      <view class="left" @click="restoreOne(s)">
        <text class="name">{{ s.name }}</text>
        <text class="url">{{ s.url }}</text>
        <text v-if="statusText(s)" class="status" :class="{ bad: isBad(s) }">{{ statusText(s) }}</text>
      </view>
      <switch :checked="s.enabled" color="#c4a574" @change="(e) => toggle(i, e)" />
    </view>

    <button class="btn" type="primary" @click="save">保存</button>
    <button class="btn ghost" @click="reset">恢复默认源列表</button>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { DEFAULT_SOURCES } from '../config.js'
import { loadSources, saveSources } from '../utils/sources.js'
import {
  getHealth,
  pauseLabel,
  restoreSource,
  restoreAllSources,
  isSourcePaused,
} from '../utils/health.js'
import { loadUiPrefs, saveUiPrefs } from '../utils/prefs.js'
import { applyTheme } from '../utils/theme.js'

const list = ref([])
const tick = ref(0)
const theme = ref('dark')
const recommend = ref('cms')
const recommendOptions = [
  { id: 'cms', name: 'CMS 分类' },
  { id: 'douban', name: '豆瓣' },
  { id: 'bangumi', name: 'Bangumi' },
  { id: 'board', name: '影视榜单' },
]

onShow(() => {
  list.value = loadSources()
  const prefs = loadUiPrefs()
  theme.value = prefs.theme
  recommend.value = prefs.recommend
  tick.value++
})

function onToggleTheme() {
  theme.value = applyTheme(theme.value === 'light' ? 'dark' : 'light')
  uni.showToast({ title: theme.value === 'light' ? '已切换浅色' : '已切换深色', icon: 'none' })
}

function pickRecommend(id) {
  recommend.value = id
  saveUiPrefs({ recommend: id })
  uni.showToast({ title: '首页推荐已更新', icon: 'none' })
}

function toggle(i, e) {
  list.value[i].enabled = !!(e?.detail?.value)
}

function statusText(s) {
  tick.value
  const h = getHealth(s.id)
  const label = pauseLabel(h)
  if (label) return label + (isSourcePaused(s.id) ? ' · 点此恢复' : '')
  if (h.lastOkAt) return '最近正常'
  return ''
}

function isBad(s) {
  return isSourcePaused(s.id) || (getHealth(s.id).fails || 0) > 0
}

function restoreOne(s) {
  if (!isSourcePaused(s.id) && !(getHealth(s.id).fails > 0)) return
  restoreSource(s.id)
  tick.value++
  uni.showToast({ title: `已恢复 ${s.name}`, icon: 'none' })
}

function restoreAll() {
  restoreAllSources()
  tick.value++
  uni.showToast({ title: '已清除全部停用记录', icon: 'none' })
}

function save() {
  saveSources(list.value)
  uni.showToast({ title: '已保存', icon: 'success' })
  setTimeout(() => uni.navigateBack(), 400)
}

function reset() {
  list.value = DEFAULT_SOURCES.map((s) => ({ ...s }))
  saveSources(list.value)
  uni.showToast({ title: '已恢复默认', icon: 'none' })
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

.block {
  margin-bottom: 28rpx;
}

.block-title {
  display: block;
  font-size: 28rpx;
  font-weight: 600;
  margin-bottom: 12rpx;
}

.row.plain {
  border-bottom: none;
  padding-left: 0;
  padding-right: 0;
}

.theme-btn {
  font-size: 24rpx;
  color: var(--accent, #c4a574);
}

.chips {
  white-space: nowrap;
  margin-bottom: 8rpx;
}

.chip {
  display: inline-block;
  margin-right: 12rpx;
  padding: 8rpx 20rpx;
  border-radius: 999rpx;
  background: var(--bg-card, #18181f);
  color: var(--text-muted, #aaa);
  font-size: 24rpx;
}

.chip.on {
  background: var(--accent-bg, #3d2f24);
  color: var(--accent, #f0d9b5);
}

.tip {
  display: block;
  font-size: 24rpx;
  color: var(--text-muted, #9a93a3);
  line-height: 1.6;
  margin-bottom: 16rpx;
}

.tip.soft {
  font-size: 22rpx;
}

.actions-top {
  margin-bottom: 12rpx;
}

.mini {
  margin: 0;
}

.row {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 22rpx 8rpx;
  border-bottom: 1rpx solid var(--border, rgba(255, 255, 255, 0.06));
}

.left {
  flex: 1;
  min-width: 0;
}

.name {
  display: block;
  font-size: 28rpx;
  font-weight: 600;
}

.url {
  display: block;
  margin-top: 8rpx;
  font-size: 20rpx;
  color: var(--text-muted, #6f6878);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.status {
  display: block;
  margin-top: 8rpx;
  font-size: 22rpx;
  color: var(--text-muted, #8b8494);
}

.status.bad {
  color: var(--danger, #d4a373);
}

.btn {
  margin-top: 28rpx;
}

.btn.ghost {
  background: transparent;
  color: var(--text-muted, #d1d5db);
  border: 1rpx solid var(--border, rgba(255, 255, 255, 0.14));
}
</style>
