import { fetchText } from './net.js'

const KEY = 'vod_live_sources_v1'

export function loadLiveSources() {
  try {
    const raw = uni.getStorageSync(KEY)
    if (Array.isArray(raw)) return raw
  } catch (_) {}
  return []
}

export function saveLiveSources(list) {
  uni.setStorageSync(KEY, list)
}

export function parseM3u(text) {
  const lines = String(text || '').split(/\r?\n/)
  const channels = []
  let cur = null
  for (const line of lines) {
    const t = line.trim()
    if (t.startsWith('#EXTINF')) {
      const name = t.split(',').slice(1).join(',').trim() || '频道'
      const group = (t.match(/group-title="([^"]*)"/) || [])[1] || '未分组'
      const tvgId = (t.match(/tvg-id="([^"]*)"/) || [])[1] || ''
      cur = { name, group, tvgId, url: '' }
      continue
    }
    if (!t || t.startsWith('#')) continue
    if (cur) {
      cur.url = t
      channels.push(cur)
      cur = null
    } else if (/^https?:\/\//i.test(t)) {
      channels.push({ name: '频道', group: '未分组', tvgId: '', url: t })
    }
  }
  return channels
}

function parseXmltvTime(raw) {
  const m = String(raw || '').match(/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/)
  if (!m) return 0
  const [, Y, M, D, h, mi, s] = m
  return new Date(`${Y}-${M}-${D}T${h}:${mi}:${s}`).getTime()
}

export function parseEpg(xml) {
  const map = {}
  const re = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi
  let m
  while ((m = re.exec(xml))) {
    const attrs = m[1]
    const body = m[2]
    const channel = (attrs.match(/\bchannel="([^"]*)"/) || [])[1] || ''
    const start = parseXmltvTime((attrs.match(/\bstart="([^"]*)"/) || [])[1])
    const stop = parseXmltvTime((attrs.match(/\bstop="([^"]*)"/) || [])[1])
    const title = ((body.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim()
    if (!channel || !title) continue
    if (!map[channel]) map[channel] = []
    map[channel].push({ start, stop, title })
  }
  return map
}

export function currentProgramme(map, tvgId, now = Date.now()) {
  const list = map?.[tvgId] || []
  const hit = list.find((p) => p.start <= now && now < p.stop)
  const next = list.find((p) => p.start > now)
  return { now: hit || null, next: next || null }
}

export async function loadPlaylist(url) {
  const text = await fetchText(url)
  return parseM3u(text)
}

export async function loadEpg(url) {
  if (!url) return {}
  let buf
  const final = url
  if (typeof fetch === 'function') {
    const { toProxy } = await import('./net.js')
    const res = await fetch(toProxy(final))
    if (!res.ok) throw new Error(`EPG HTTP ${res.status}`)
    if (/\.gz(\?|$)/i.test(url) && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('gzip')
      buf = await new Response(res.body.pipeThrough(ds)).text()
    } else {
      buf = await res.text()
    }
  } else {
    buf = await fetchText(url)
  }
  return parseEpg(buf)
}
