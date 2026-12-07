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

export async function attachHls(video, url, { adFilter, segCache }) {
  if (!Hls.isSupported()) return null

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
    enableWorker: true,
    loader: Loader,
    maxBufferLength: segCache ? 90 : 20,
    maxMaxBufferLength: segCache ? 180 : 40,
  })
  hls.loadSource(proxyUrl(url))
  hls.attachMedia(video)
  hls.on(Hls.Events.ERROR, (_, data) => {
    if (data?.fatal) hls.destroy()
  })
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
