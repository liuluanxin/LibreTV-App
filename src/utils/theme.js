import { loadUiPrefs, saveUiPrefs } from './prefs.js'

const dark = {
  '--bg': '#0b0b0f',
  '--bg-card': '#18181f',
  '--bg-soft': '#14141a',
  '--text': '#f5f5f5',
  '--text-muted': '#9a93a3',
  '--accent': '#c4a574',
  '--accent-bg': '#3d2f24',
  '--border': 'rgba(255,255,255,.12)',
  '--danger': '#d4a373',
}

const light = {
  '--bg': '#f4f2ee',
  '--bg-card': '#ffffff',
  '--bg-soft': '#ebe7e0',
  '--text': '#1c1917',
  '--text-muted': '#78716c',
  '--accent': '#9a6b3f',
  '--accent-bg': '#efe2d3',
  '--border': 'rgba(28,25,23,.12)',
  '--danger': '#b45309',
}

export function themeVars(mode) {
  return mode === 'light' ? light : dark
}

export function applyTheme(mode) {
  const m = mode === 'light' ? 'light' : 'dark'
  saveUiPrefs({ theme: m })
  const vars = themeVars(m)
  try {
    if (typeof document !== 'undefined') {
      const root = document.documentElement
      Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v))
      root.dataset.theme = m
      document.body.style.background = vars['--bg']
      document.body.style.color = vars['--text']
      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta) meta.setAttribute('content', vars['--bg'])
    }
  } catch (_) {}
  try {
    uni.setNavigationBarColor({
      frontColor: m === 'light' ? '#000000' : '#ffffff',
      backgroundColor: m === 'light' ? '#f4f2ee' : '#0b0b0f',
    })
  } catch (_) {}
  return m
}

export function initTheme() {
  return applyTheme(loadUiPrefs().theme)
}

export function toggleTheme() {
  const cur = loadUiPrefs().theme
  return applyTheme(cur === 'light' ? 'dark' : 'light')
}
