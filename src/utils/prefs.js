const KEY = 'vod_ui_prefs_v1'

const defaults = {
  theme: 'dark', // dark | light
  recommend: 'cms', // cms | douban | bangumi | board
}

export function loadUiPrefs() {
  try {
    const raw = uni.getStorageSync(KEY)
    if (!raw || typeof raw !== 'object') return { ...defaults }
    return { ...defaults, ...raw }
  } catch (_) {
    return { ...defaults }
  }
}

export function saveUiPrefs(partial) {
  const next = { ...loadUiPrefs(), ...partial }
  uni.setStorageSync(KEY, next)
  return next
}
