import { fetchText, toProxy } from './net.js'
import { listSegmentUrls, pickVariant, stripDiscontinuityAds } from './m3u8.js'

function saveBlob(blob, filename) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

export async function downloadEpisode(url, title, onProgress) {
  if (/\.mp4(\?|$)/i.test(url)) {
    const res = await fetch(toProxy(url))
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    saveBlob(await res.blob(), `${title || 'video'}.mp4`)
    return
  }

  let text = await fetchText(url)
  let mediaUrl = url
  if (text.includes('#EXT-X-STREAM-INF')) {
    mediaUrl = pickVariant(text, url)
    if (!mediaUrl) throw new Error('没有可下载的清晰度')
    text = await fetchText(mediaUrl)
  }
  text = stripDiscontinuityAds(text)
  const segs = listSegmentUrls(text, mediaUrl)
  if (!segs.length) throw new Error('没有分片')

  const parts = []
  for (let i = 0; i < segs.length; i++) {
    onProgress?.(i + 1, segs.length)
    const res = await fetch(toProxy(segs[i]))
    if (!res.ok) throw new Error(`分片 ${i + 1} HTTP ${res.status}`)
    parts.push(new Uint8Array(await res.arrayBuffer()))
  }
  const blob = new Blob(parts, { type: 'video/mp2t' })
  saveBlob(blob, `${title || 'video'}.ts`)
}
