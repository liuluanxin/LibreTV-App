import { toProxy, shouldProxy } from './net.js'
import { fetchDetail } from './cms.js'
import {
  parseBestHeightFromM3u8,
  qualityLabel,
  describeQualityBadge,
  summarizeQuality,
  compactRemarks,
} from './quality.js'

/** 对播放地址测速：TTFB + 前 64KB 吞吐。返回 ms / kbps。 */
export async function probeUrl(url, { timeout = 8000 } = {}) {
  if (!url) return { ok: false, ms: 99999, kbps: 0, error: 'empty' }
  const finalUrl = toProxy(url)
  const t0 = Date.now()
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = setTimeout(() => ctrl?.abort(), timeout)
  try {
    let res
    if (typeof fetch === 'function' && (shouldProxy(url) || true)) {
      res = await fetch(finalUrl, {
        method: 'GET',
        headers: { Range: 'bytes=0-65535', Accept: '*/*' },
        signal: ctrl?.signal,
      })
    } else {
      throw new Error('no fetch')
    }
    const ttfb = Date.now() - t0
    if (!res.ok && res.status !== 206) {
      return { ok: false, ms: ttfb, kbps: 0, error: `HTTP ${res.status}` }
    }
    const buf = await res.arrayBuffer()
    const ms = Math.max(1, Date.now() - t0)
    const kbps = Math.round((buf.byteLength * 8) / ms)
    return { ok: true, ms: ttfb, kbps, bytes: buf.byteLength, text: tryDecode(buf) }
  } catch (e) {
    const msg = e?.name === 'AbortError' ? '超时' : (e?.message || 'fail')
    return { ok: false, ms: Date.now() - t0, kbps: 0, error: msg }
  } finally {
    clearTimeout(timer)
  }
}

function tryDecode(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(buf.slice(0, Math.min(buf.byteLength, 65536)))
  } catch (_) {
    return ''
  }
}

/** 轻量画质探测：拉 m3u8 前缀，解析 master 档位；失败则标未测到 */
export async function probeQualityLight(url, { timeout = 8000 } = {}) {
  if (!url) return { height: undefined, error: '无地址', from: 'probe' }
  const probe = await probeUrl(url, { timeout })
  if (!probe.ok) {
    return { height: undefined, error: probe.error || '探测失败', from: 'probe' }
  }
  const text = probe.text || ''
  if (text.includes('#EXTM3U') || text.includes('#EXT-X-STREAM-INF')) {
    const height = parseBestHeightFromM3u8(text)
    if (height) return { height, from: 'probe' }
    // media playlist：无 RESOLUTION，不算失败
    if (text.includes('#EXTINF')) return { height: undefined, from: 'probe' }
  }
  // 非 m3u8 直链：未知（可播放后再记）
  return { height: undefined, from: 'probe' }
}

function pickSampleEpisode(groups, epIndex = 0) {
  if (!groups?.length) return null
  // 与网页类似：多集时优先中间集，避开坏首集
  const g = groups[0]
  const eps = g?.episodes || []
  if (!eps.length) return null
  if (eps.length === 1) return eps[0]
  const mid = Math.floor(eps.length / 2)
  const idx = Number.isFinite(epIndex) && epIndex >= 0 && epIndex < eps.length ? epIndex : mid
  return eps[idx] || eps[mid] || eps[0]
}

function decorateSource(s, extras = {}) {
  const quality = extras.quality || s.quality
  const badge = describeQualityBadge(quality, !!extras.probing)
  const remarks = compactRemarks(extras.remarks ?? s.remarks ?? extras.detail?.remarks)
  return {
    ...s,
    ...extras,
    quality,
    qualityLabel: badge?.kind === 'value' ? badge.label : (qualityLabel(quality?.height) || ''),
    qualityBadge: badge,
    remarks,
  }
}

/**
 * 对同名多源测速：拉详情取首条可播地址，再测速排序。
 * 返回带 speedMs / speedKbps / speedLabel 的 sources 新数组。
 */
export async function rankSourcesBySpeed(sources, { epIndex = 0, concurrency = 3 } = {}) {
  const ranked = await rankSourcesForSelect(sources, { epIndex, concurrency, preferQuality: false })
  return ranked
}

/**
 * 网页「选择来源」风格：画质探测 + 测速，按清晰度优先排序。
 */
export async function rankSourcesForSelect(sources, {
  epIndex = 0,
  concurrency = 3,
  preferQuality = true,
  onProgress,
} = {}) {
  const list = [...(sources || [])]
  const jobs = list.map((s, idx) => async () => {
    try {
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
      const d = await fetchDetail(s.sourceUrl, s.vodId)
      const detailMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0)
      const groups = d.groups || []
      const ep = pickSampleEpisode(groups, epIndex)
      if (!ep?.url) {
        const quality = { height: undefined, error: '无地址', from: 'probe' }
        return decorateSource(s, {
          speedOk: false,
          speedMs: 99999,
          speedKbps: 0,
          speedLabel: '无地址',
          detailMs,
          groups,
          detail: d,
          quality,
          remarks: d.remarks || d.type || '',
        })
      }
      const [speed, quality] = await Promise.all([
        probeUrl(ep.url),
        probeQualityLight(ep.url),
      ])
      const label = speed.ok
        ? `${speed.ms}ms · ${speed.kbps || 0}kb/s`
        : (speed.error || '失败')
      // 拉流失败也记为画质失败（若画质仍未知）
      const q = quality.height || !quality.error
        ? quality
        : { height: undefined, error: quality.error || speed.error || '探测失败', from: 'probe' }
      if (!q.height && !q.error && !speed.ok) {
        q.error = speed.error || '探测失败'
      }
      return decorateSource(s, {
        speedOk: speed.ok,
        speedMs: speed.ms,
        speedKbps: speed.kbps,
        speedLabel: label,
        detailMs,
        groups,
        detail: d,
        sampleUrl: ep.url,
        quality: q,
        remarks: d.remarks || d.type || '',
        _idx: idx,
      })
    } catch (e) {
      const quality = { height: undefined, error: e?.message || '失败', from: 'probe' }
      return decorateSource(s, {
        speedOk: false,
        speedMs: 99999,
        speedKbps: 0,
        speedLabel: e?.message || '失败',
        quality,
        _idx: idx,
      })
    } finally {
      onProgress?.(idx)
    }
  })

  const out = []
  let i = 0
  async function worker() {
    while (i < jobs.length) {
      const cur = i++
      out[cur] = await jobs[cur]()
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length || 1) }, () => worker()))

  out.sort((a, b) => {
    if (preferQuality) {
      const ha = a.quality?.height || 0
      const hb = b.quality?.height || 0
      if (ha !== hb) return hb - ha
    }
    if (a.speedOk !== b.speedOk) return a.speedOk ? -1 : 1
    if (a.speedMs !== b.speedMs) return a.speedMs - b.speedMs
    return (b.speedKbps || 0) - (a.speedKbps || 0)
  })
  return out
}

export function formatSpeed(s) {
  if (!s) return ''
  if (s.speedLabel) return s.speedLabel
  if (s.speedOk) return `${s.speedMs}ms`
  return '未测'
}

export function sourceSelectSummary(sources) {
  const entries = (sources || []).map((s) => s.quality)
  const sum = summarizeQuality(entries)
  const parts = []
  if (sum.best) parts.push(`最高 ${sum.best}`)
  if (sum.failed > 0) parts.push(`${sum.failed} 源未探测`)
  if (!parts.length && sum.total) parts.push('探测完成')
  return { ...sum, text: parts.join(' · ') }
}
