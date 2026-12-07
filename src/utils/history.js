const HISTORY_KEY = 'vod_history_v1'
const SETTINGS_KEY = 'vod_player_settings_v1'
const MAX_ITEMS = 80

export function historyKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
}

export function loadPlayerSettings() {
  try {
    const raw = uni.getStorageSync(SETTINGS_KEY)
    if (raw && typeof raw === 'object') {
      return {
        autoNext: raw.autoNext !== false,
      }
    }
  } catch (_) {}
  return { autoNext: true }
}

export function savePlayerSettings(partial) {
  const next = { ...loadPlayerSettings(), ...partial }
  uni.setStorageSync(SETTINGS_KEY, next)
  return next
}

function loadMap() {
  try {
    const raw = uni.getStorageSync(HISTORY_KEY)
    return raw && typeof raw === 'object' ? raw : {}
  } catch (_) {
    return {}
  }
}

function saveMap(map) {
  const entries = Object.entries(map).sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
  const trimmed = Object.fromEntries(entries.slice(0, MAX_ITEMS))
  uni.setStorageSync(HISTORY_KEY, trimmed)
}

export function getProgress(title) {
  const key = historyKey(title)
  return loadMap()[key] || null
}

export function listRecent(limit = 12) {
  return Object.values(loadMap())
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, limit)
}

export function saveProgress(entry) {
  const key = historyKey(entry.title)
  if (!key) return
  const map = loadMap()
  map[key] = {
    title: entry.title,
    pic: entry.pic || '',
    sourceId: entry.sourceId || '',
    sourceName: entry.sourceName || '',
    sourceUrl: entry.sourceUrl || '',
    vodId: entry.vodId || '',
    from: entry.from || '',
    epIndex: Number(entry.epIndex) || 0,
    epName: entry.epName || '',
    position: Math.max(0, Number(entry.position) || 0),
    duration: Math.max(0, Number(entry.duration) || 0),
    updatedAt: Date.now(),
  }
  saveMap(map)
}

export function clearHistory() {
  uni.removeStorageSync(HISTORY_KEY)
}
