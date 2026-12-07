import { toProxy, shouldProxy } from './net.js'
import { fetchDetail } from './cms.js'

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
    const kbps = Math.round((buf.byteLength * 8) / ms) // kb/s approx from bytes/ms * 8
    return { ok: true, ms: ttfb, kbps, bytes: buf.byteLength }
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, kbps: 0, error: e?.message || 'fail' }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 对同名多源测速：拉详情取首条可播地址，再测速排序。
 * 返回带 speedMs / speedKbps / speedLabel 的 sources 新数组。
 */
export async function rankSourcesBySpeed(sources, { epIndex = 0, concurrency = 3 } = {}) {
  const list = [...(sources || [])]
  const jobs = list.map((s) => async () => {
    try {
      const d = await fetchDetail(s.sourceUrl, s.vodId)
      const groups = d.groups || []
      const g = groups[0]
      const ep = g?.episodes?.[Math.min(epIndex, (g?.episodes?.length || 1) - 1)]
      if (!ep?.url) {
        return { ...s, speedOk: false, speedMs: 99999, speedKbps: 0, speedLabel: '无地址', groups, detail: d }
      }
      const probe = await probeUrl(ep.url)
      const label = probe.ok
        ? `${probe.ms}ms · ${probe.kbps || 0}kb/s`
        : (probe.error || '失败')
      return {
        ...s,
        speedOk: probe.ok,
        speedMs: probe.ms,
        speedKbps: probe.kbps,
        speedLabel: label,
        groups,
        detail: d,
        sampleUrl: ep.url,
      }
    } catch (e) {
      return {
        ...s,
        speedOk: false,
        speedMs: 99999,
        speedKbps: 0,
        speedLabel: e?.message || '失败',
      }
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
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, () => worker()))
  out.sort((a, b) => {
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
