import Hls from 'hls.js'
import { rewritePlaylist } from './m3u8.js'
import { toProxy as proxyUrl } from './net.js'

const CACHE = 'libretv-seg'

function emptyStats(loaded) {
  const now = performance.now()
  return {
    aborted: false,
    loaded,
    retry: 0,
    total: loaded,
    chunkCount: 1,
    bwEstimate: 0,
    loading: { start: now, first: now, end: now },
    parsing: { start: now, end: now },
    buffering: { start: now, first: now, end: now },
  }
}

export function isDirectVideo(url) {
  return /\.(mp4|webm|mkv|mov|m4v|flv)(\?|$)/i.test(String(url || ''))
}

export function isProbablyHls(url) {
  const u = String(url || '')
  if (!u) return false
  if (isDirectVideo(u)) return false
  if (/\.m3u8(\?|$)/i.test(u)) return true
  if (/\bm3u8\b/i.test(u)) return true
  // 多数采集站播放地址无扩展名，默认按 HLS 处理
  return /^https?:\/\//i.test(u)
}

function extractEmbeddedM3u8(text, pageUrl) {
  if (!text) return ''
  const patterns = [
    /var\s+main\s*=\s*["']([^"']+\.m3u8[^"']*)["']/i,
    /(?:const|let|var)\s+vid\s*=\s*["']([^"']+\.m3u8[^"']*)["']/i,
    /url\s*:\s*["']([^"']+\.m3u8[^"']*)["']/i,
    /["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/i,
    /["'](\/?[^"']+\.m3u8[^"']*)["']/i,
  ]
  for (const re of patterns) {
    const m = text.match(re)
    if (!m?.[1]) continue
    try {
      return new URL(m[1], pageUrl).href
    } catch (_) {}
  }
  return ''
}

async function probeOk(url) {
  try {
    const res = await fetch(proxyUrl(url))
    if (!res.ok) return false
    const text = await res.text()
    return text.includes('#EXTM3U') || text.includes('#EXT-X-')
  } catch (_) {
    return false
  }
}

/** 有些线路返回播放页而不是清单，先把真正的 m3u8 抠出来。 */
export async function resolveMediaUrl(url) {
  const target = proxyUrl(url)
  let res
  try {
    res = await fetch(target)
  } catch (_) {
    throw new Error('源站连不上，请换线路')
  }
  if (!res.ok) {
    // 常见：无后缀播放页实际可用 /index.m3u8
    if (!/\.m3u8(\?|$)/i.test(url)) {
      const guess = url.replace(/\/?$/, '/') + 'index.m3u8'
      if (await probeOk(guess)) return guess
    }
    throw new Error(res.status === 502 || res.status === 444
      ? '这条线路被源站拒绝，请换线路'
      : `线路请求失败 ${res.status}`)
  }
  const type = res.headers.get('content-type') || ''
  const text = await res.text()
  const head = text.trimStart().slice(0, 20)
  if (head.startsWith('#EXTM3U') || text.includes('#EXT-X-')) return url
  if (/text\/html|javascript/i.test(type) || head.startsWith('<') || /var\s+main\s*=|const\s+vid\s*=/.test(text)) {
    const next = extractEmbeddedM3u8(text, url)
    if (next && next !== url) return resolveMediaUrl(next)
    if (!/\.m3u8(\?|$)/i.test(url)) {
      const guess = url.replace(/\/?$/, '/') + 'index.m3u8'
      if (await probeOk(guess)) return guess
    }
    throw new Error('这条是网页播放页，没解析到可用地址，请换含 m3u8 的线路')
  }
  return url
}

export async function attachHls(video, url, { adFilter, segCache } = {}) {
  if (!video || !url) return null
  url = await resolveMediaUrl(url)

  // Safari 原生 HLS
  if (!Hls.isSupported()) {
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = proxyUrl(url)
      return { native: true, destroy() { video.removeAttribute('src'); video.load() } }
    }
    return null
  }

  const Base = Hls.DefaultConfig.loader
  const filterOn = adFilter
  const cacheOn = segCache

  class Loader extends Base {
    load(context, config, callbacks) {
      const type = context.type
      const isPlaylist = type === 'manifest' || type === 'level'
      const onSuccess = callbacks.onSuccess

      const finish = (response, stats, ctx, details) => {
        if (isPlaylist && typeof response.data === 'string') {
          response.data = rewritePlaylist(response.data, ctx.url || url, filterOn)
        }
        if (cacheOn && response?.data instanceof ArrayBuffer && ctx?.url) {
          caches.open(CACHE).then((c) => c.put(ctx.url, new Response(response.data.slice(0)))).catch(() => {})
        }
        onSuccess(response, stats, ctx, details)
      }

      if (cacheOn && context.responseType === 'arraybuffer' && context.url && typeof caches !== 'undefined') {
        caches.open(CACHE).then(async (c) => {
          const hit = await c.match(context.url)
          if (!hit) {
            callbacks.onSuccess = finish
            super.load(context, config, callbacks)
            return
          }
          const buf = await hit.arrayBuffer()
          finish({ data: buf, url: context.url }, emptyStats(buf.byteLength), context, null)
        }).catch(() => {
          callbacks.onSuccess = finish
          super.load(context, config, callbacks)
        })
        return
      }

      callbacks.onSuccess = finish
      super.load(context, config, callbacks)
    }
  }

  const hls = new Hls({
    enableWorker: false,
    loader: Loader,
    maxBufferLength: segCache ? 90 : 20,
    maxMaxBufferLength: segCache ? 180 : 40,
  })

  const ready = new Promise((resolve, reject) => {
    let settled = false
    const ok = () => {
      if (settled) return
      settled = true
      resolve(hls)
    }
    const bad = (err) => {
      if (settled) return
      settled = true
      reject(err || new Error('HLS load failed'))
    }
    hls.on(Hls.Events.MANIFEST_PARSED, ok)
    hls.on(Hls.Events.ERROR, (_, data) => {
      if (!data?.fatal) return
      if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
        try { hls.startLoad(); return } catch (_) {}
      }
      if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
        try { hls.recoverMediaError(); return } catch (_) {}
      }
      bad(new Error(data.details || 'HLS fatal'))
    })
    setTimeout(() => bad(new Error('HLS timeout')), 20000)
  })

  hls.loadSource(proxyUrl(url))
  hls.attachMedia(video)
  await ready
  return hls
}

export function findVideoEl() {
  if (typeof document === 'undefined') return null
  const nodes = document.querySelectorAll('video')
  return nodes.length ? nodes[nodes.length - 1] : null
}

export async function clearSegCache() {
  if (typeof caches === 'undefined') return
  await caches.delete(CACHE)
}
