const KEY = 'vod_skip_marks_v1'

function tid(title) {
  return String(title || '').toLowerCase().replace(/[\s\u3000]+/g, '')
}

function empty() {
  return {
    introEnd: null,
    midStart: null,
    midEnd: null,
    outroStart: null,
    auto: true,
    ads: [],
  }
}

function all() {
  try {
    const raw = uni.getStorageSync(KEY)
    return raw && typeof raw === 'object' ? raw : {}
  } catch (_) {
    return {}
  }
}

export function loadMarks(title) {
  return { ...empty(), ...(all()[tid(title)] || {}) }
}

export function saveMarks(title, marks) {
  const map = all()
  map[tid(title)] = marks
  uni.setStorageSync(KEY, map)
}

const PREF_KEY = 'vod_play_prefs_v1'

export function loadPrefs() {
  try {
    const raw = uni.getStorageSync(PREF_KEY)
    if (raw && typeof raw === 'object') {
      return {
        rate: Number(raw.rate) || 1,
        adFilter: raw.adFilter !== false,
        segCache: raw.segCache !== false,
        autoSkip: raw.autoSkip !== false,
      }
    }
  } catch (_) {}
  return { rate: 1, adFilter: true, segCache: true, autoSkip: true }
}

export function savePrefs(partial) {
  const next = { ...loadPrefs(), ...partial }
  uni.setStorageSync(PREF_KEY, next)
  return next
}
