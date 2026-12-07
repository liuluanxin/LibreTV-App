import { resolveAbs, toProxy, unwrapProxy } from './net.js'

/** 去掉 DISCONTINUITY 切出来的短广告组，保留正片最长的几组。 */
export function stripDiscontinuityAds(text) {
  if (!text || !text.includes('#EXT-X-DISCONTINUITY')) return text
  const lines = text.split(/\r?\n/)
  const head = []
  const groups = []
  let group = []
  let dur = 0
  let segs = 0
  let started = false
  let pending = 0

  const flush = () => {
    if (group.length) groups.push({ lines: group, dur, segs })
    group = []
    dur = 0
    segs = 0
  }

  for (const line of lines) {
    const t = line.trim()
    if (t === '#EXT-X-DISCONTINUITY') {
      if (started) flush()
      continue
    }
    if (t.startsWith('#EXTINF')) {
      started = true
      const m = t.match(/#EXTINF:([0-9.]+)/)
      pending = m ? Number(m[1]) : 0
      group.push(line)
      continue
    }
    if (started && t && !t.startsWith('#')) {
      group.push(line)
      dur += pending
      segs += 1
      pending = 0
      continue
    }
    if (!started) head.push(line)
    else group.push(line)
  }
  flush()
  if (groups.length <= 1) return text
  const maxDur = Math.max(...groups.map((g) => g.dur))
  let kept = groups.filter((g) => g.dur >= Math.max(20, maxDur * 0.25))
  if (!kept.length) kept = [groups.reduce((a, b) => (a.dur >= b.dur ? a : b))]
  return [...head, ...kept.flatMap((g) => g.lines)].join('\n')
}

export function rewritePlaylist(text, playlistUrl, adFilter) {
  const realBase = unwrapProxy(playlistUrl)
  const body = adFilter ? stripDiscontinuityAds(text) : text
  return body
    .split(/\r?\n/)
    .map((line) => {
      const t = line.trim()
      if (!t) return line
      if (t.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_, u) => `URI="${toProxy(resolveAbs(u, realBase))}"`)
      }
      return toProxy(resolveAbs(t, realBase))
    })
    .join('\n')
}

export function listSegmentUrls(text, playlistUrl) {
  const realBase = unwrapProxy(playlistUrl)
  const urls = []
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    urls.push(resolveAbs(t, realBase))
  }
  return urls
}

export function pickVariant(masterText, masterUrl) {
  const lines = masterText.split(/\r?\n/)
  let bestBw = -1
  let bestUrl = ''
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim()
    if (!t.startsWith('#EXT-X-STREAM-INF')) continue
    const bw = Number((t.match(/BANDWIDTH=(\d+)/) || [])[1] || 0)
    const next = (lines[i + 1] || '').trim()
    if (!next || next.startsWith('#')) continue
    if (bw >= bestBw) {
      bestBw = bw
      bestUrl = resolveAbs(next, unwrapProxy(masterUrl))
    }
  }
  return bestUrl
}
