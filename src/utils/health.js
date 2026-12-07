const HEALTH_KEY = 'vod_health_v1'

/** 连续失败 2 次触发停用；停用档位：30 分钟 → 24 小时 → 长期 */
const FAIL_THRESHOLD = 2
const PAUSE_MS = [30 * 60 * 1000, 24 * 60 * 60 * 1000, null]

function load() {
  try {
    const raw = uni.getStorageSync(HEALTH_KEY)
    return raw && typeof raw === 'object' ? raw : {}
  } catch (_) {
    return {}
  }
}

function save(map) {
  uni.setStorageSync(HEALTH_KEY, map)
}

function ensure(map, sourceId) {
  if (!map[sourceId]) {
    map[sourceId] = { fails: 0, level: 0, pausedUntil: 0, lastError: '', lastOkAt: 0 }
  }
  return map[sourceId]
}

export function isSourcePaused(sourceId) {
  const map = load()
  const h = map[sourceId]
  if (!h) return false
  if (h.pausedUntil === -1) return true
  if (h.pausedUntil && Date.now() < h.pausedUntil) return true
  if (h.pausedUntil && Date.now() >= h.pausedUntil) {
    // 到期自动解禁，保留 level 不降（下次失败会再升）
    h.pausedUntil = 0
    h.fails = 0
    save(map)
    return false
  }
  return false
}

export function getHealth(sourceId) {
  return ensure(load(), sourceId)
}

export function getAllHealth() {
  return load()
}

export function markSourceSuccess(sourceId) {
  const map = load()
  const h = ensure(map, sourceId)
  h.fails = 0
  h.lastOkAt = Date.now()
  h.lastError = ''
  // 成功降一档惩罚等级
  if (h.level > 0) h.level -= 1
  if (h.pausedUntil > 0 || h.pausedUntil === -1) h.pausedUntil = 0
  save(map)
}

export function markSourceFailure(sourceId, errorMsg = '') {
  const map = load()
  const h = ensure(map, sourceId)
  h.fails += 1
  h.lastError = String(errorMsg || '').slice(0, 80)
  if (h.fails >= FAIL_THRESHOLD) {
    const ms = PAUSE_MS[Math.min(h.level, PAUSE_MS.length - 1)]
    h.pausedUntil = ms == null ? -1 : Date.now() + ms
    h.level = Math.min(h.level + 1, PAUSE_MS.length - 1)
    h.fails = 0
  }
  save(map)
  return h
}

export function restoreSource(sourceId) {
  const map = load()
  map[sourceId] = { fails: 0, level: 0, pausedUntil: 0, lastError: '', lastOkAt: Date.now() }
  save(map)
}

export function restoreAllSources() {
  save({})
}

export function pauseLabel(h) {
  if (!h) return ''
  if (h.pausedUntil === -1) return '长期停用'
  if (h.pausedUntil && Date.now() < h.pausedUntil) {
    const left = h.pausedUntil - Date.now()
    if (left > 60 * 60 * 1000) return `停用约 ${Math.ceil(left / 3600000)} 小时`
    return `停用约 ${Math.ceil(left / 60000)} 分钟`
  }
  if (h.fails > 0) return `连续失败 ${h.fails}`
  return ''
}
