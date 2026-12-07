/** 与网页版 quality.ts 对齐的画质标签 / 徽章描述 */

const TIERS = [
  [2160, '4K'],
  [1440, '2K'],
  [1080, '1080P'],
  [720, '720P'],
  [540, '540P'],
  [480, '480P'],
  [360, '360P'],
]

export function qualityKey(sourceKey, vodId) {
  return `${sourceKey}:${vodId}`
}

export function qualityLabel(height) {
  if (!height || height <= 0) return undefined
  let best
  for (const tier of TIERS) {
    const [h] = tier
    if (Math.abs(h - height) <= 0.15 * h) {
      if (!best || Math.abs(h - height) < Math.abs(best[0] - height)) best = tier
    }
  }
  return best ? best[1] : `${height}P`
}

function failureReasonLabel(error) {
  if (!error) return undefined
  if (/中断|断开|送达|网关拦截/.test(error)) return '连接中断'
  if (error.includes('超时') || /abort|timeout/i.test(error)) return '超时'
  if (/HTTP (401|403)/.test(error)) return '防盗链'
  if (/HTTP 5\d\d|\(5\d\d\)/.test(error)) return '网关异常'
  if (error.includes('未找到') || error.includes('无地址')) return '无资源'
  if (error.includes('无效')) return '源无效'
  return undefined
}

/** @returns {{ kind, label?, reason?, title, retryable }} */
export function describeQualityBadge(entry, loading = false) {
  if (loading) return { kind: 'loading', label: '…', title: '正在探测画质…', retryable: false }
  if (!entry) return undefined
  const label = qualityLabel(entry.height)
  if (label) {
    return {
      kind: 'value',
      label,
      title: entry.from === 'play'
        ? `播放实测的真实分辨率（${entry.height}P）`
        : `解析播放列表得到的档位（${entry.height}P）`,
      retryable: false,
    }
  }
  if (entry.error) {
    const reason = failureReasonLabel(entry.error)
    return {
      kind: 'failed',
      label: '未测到',
      reason,
      title: `本次没测到画质：${entry.error}`,
      retryable: true,
    }
  }
  return {
    kind: 'unknown',
    label: '',
    title: '单码率或直链，播放列表里没有画质信息',
    retryable: false,
  }
}

export function summarizeQuality(entries) {
  let bestHeight
  let known = 0
  let failed = 0
  let total = 0
  for (const e of entries) {
    if (!e) continue
    total += 1
    if (e.height > 0) {
      known += 1
      if (bestHeight == null || e.height > bestHeight) bestHeight = e.height
    } else if (e.error) {
      failed += 1
    }
  }
  return {
    best: qualityLabel(bestHeight),
    bestHeight,
    known,
    failed,
    total,
  }
}

/** 从 master m3u8 文本解析最高清晰度（高度） */
export function parseBestHeightFromM3u8(text) {
  if (!text || !text.includes('#EXT-X-STREAM-INF')) return undefined
  let best
  let cur
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('#EXT-X-STREAM-INF')) {
      const bw = parseInt(line.match(/BANDWIDTH=(\d+)/)?.[1] || '0', 10)
      const res = line.match(/RESOLUTION=(\d+)x(\d+)/)
      cur = {
        bandwidth: bw,
        height: res ? Math.min(parseInt(res[1], 10), parseInt(res[2], 10)) : undefined,
      }
      continue
    }
    if (!line || line.startsWith('#') || !cur) continue
    let h = cur.height
    if (!h && cur.bandwidth > 0) {
      for (const [bw, height] of [[2e7, 4320], [1e7, 2160], [5e6, 1080], [3e6, 720], [15e5, 540], [8e5, 480], [4e5, 360]]) {
        if (cur.bandwidth >= bw) { h = height; break }
      }
      if (!h) h = 240
    }
    if (h && (best == null || h > best)) best = h
    cur = undefined
  }
  return best
}

export function compactRemarks(text) {
  if (!text) return ''
  return String(text).replace(/\s+/g, ' ').trim().slice(0, 24)
}
