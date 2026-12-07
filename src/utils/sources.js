import { DEFAULT_SOURCES, SOURCES_KEY } from '../config.js'
import { isSourcePaused } from './health.js'

export function loadSources() {
  try {
    const raw = uni.getStorageSync(SOURCES_KEY)
    if (raw && Array.isArray(raw) && raw.length) return raw
  } catch (_) {}
  return DEFAULT_SOURCES.map((s) => ({ ...s }))
}

export function saveSources(list) {
  uni.setStorageSync(SOURCES_KEY, list)
}

/** 用户开启且未被健康度停用的源 */
export function enabledSources({ includePaused = false } = {}) {
  return loadSources().filter((s) => {
    if (!s.enabled || !s.url) return false
    if (includePaused) return true
    return !isSourcePaused(s.id)
  })
}
