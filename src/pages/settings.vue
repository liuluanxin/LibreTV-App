<template>
  <view class="page">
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

const list = ref([])
const tick = ref(0)

onShow(() => {
  list.value = loadSources()
  tick.value++
})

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
  background: #0b0b0f;
  color: #f5f5f5;
  padding: 24rpx;
  box-sizing: border-box;
}

.tip {
  display: block;
  font-size: 24rpx;
  color: #9a93a3;
  line-height: 1.6;
  margin-bottom: 16rpx;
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
  border-bottom: 1rpx solid rgba(255, 255, 255, 0.06);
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
  color: #6f6878;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.status {
  display: block;
  margin-top: 8rpx;
  font-size: 22rpx;
  color: #8b8494;
}

.status.bad {
  color: #d4a373;
}

.btn {
  margin-top: 28rpx;
}

.btn.ghost {
  background: transparent;
  color: #d1d5db;
  border: 1rpx solid rgba(255, 255, 255, 0.14);
}
</style>
