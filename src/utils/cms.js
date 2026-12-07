/**
 * H5 浏览器预览必须走本地代理（绕 CORS）。
 * 用 hostname 判断，不依赖 UNI_PLATFORM（unh 下经常未注入）。
 * App 真机 hostname 不是 localhost，会直连采集站。
 */
function shouldProxy(url) {
  if (!/^https?:\/\//i.test(url)) return false
  try {
    if (typeof location === 'undefined') return false
    const host = location.hostname || ''
    const port = String(location.port || '')
    // 本机预览，以及用电脑 IP 打开的开发服务（5173）
    if (host === 'localhost' || host === '127.0.0.1') return true
    if (port === '5173') return true
    return false
  } catch (_) {
    return false
  }
}

/** H5 开发走本地代理；App 端直连 */
function resolveUrl(url) {
  if (shouldProxy(url)) {
    return `/cms-proxy?url=${encodeURIComponent(url)}`
  }
  return url
}

async function requestJson(url) {
  const finalUrl = resolveUrl(url)
  // 浏览器里用 fetch，避免 uni.request 仍直连外站触发 CORS
  if (shouldProxy(url) && typeof fetch === 'function') {
    const res = await fetch(finalUrl)
    const text = await res.text()
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    try {
      return JSON.parse(text)
    } catch (_) {
      throw new Error('响应不是 JSON')
    }
  }
  return new Promise((resolve, reject) => {
    uni.request({
      url: finalUrl,
      method: 'GET',
      timeout: 15000,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          let data = res.data
          if (typeof data === 'string') {
            try {
              data = JSON.parse(data)
            } catch (_) {
              reject(new Error('响应不是 JSON'))
              return
            }
          }
          resolve(data)
          return
        }
        reject(new Error(`HTTP ${res.statusCode}`))
      },
      fail: (err) => reject(err || new Error('network fail')),
    })
  })
}

function asList(data) {
  if (!data) return []
  if (Array.isArray(data.list)) return data.list
  if (data.list == null) return []
  return []
}

function mapRows(source, rows) {
  const base = String(source.url || '').replace(/\/$/, '')
  return rows.map((row) => ({
    vodId: String(row.vod_id ?? ''),
    name: row.vod_name || '未命名',
    pic: row.vod_pic || '',
    remarks: row.vod_remarks || row.vod_continu || '',
    year: row.vod_year || '',
    type: row.type_name || '',
    sourceId: source.id,
    sourceName: source.name,
    sourceUrl: base,
  }))
}

/** 解析 vod_play_url / vod_play_from */
export function parsePlayGroups(item) {
  const froms = String(item.vod_play_from || '默认').split('$$$')
  const urls = String(item.vod_play_url || '').split('$$$')
  const groups = []

  for (let i = 0; i < Math.max(froms.length, urls.length); i++) {
    const from = froms[i] || `线路${i + 1}`
    const chunk = urls[i] || ''
    const episodes = []
    for (const part of chunk.split('#')) {
      if (!part) continue
      const idx = part.indexOf('$')
      if (idx < 0) {
        if (/^https?:\/\//i.test(part)) episodes.push({ name: `第${episodes.length + 1}集`, url: part })
        continue
      }
      const name = part.slice(0, idx) || `第${episodes.length + 1}集`
      const url = part.slice(idx + 1)
      if (url) episodes.push({ name, url })
    }
    if (episodes.length) groups.push({ from, episodes })
  }
  return groups
}

export async function searchOne(source, keyword) {
  const base = String(source.url || '').replace(/\/$/, '')
  const q = encodeURIComponent(keyword)
  const data = await requestJson(`${base}?ac=videolist&wd=${q}`)
  return mapRows(source, asList(data))
}

/** 最新/热播列表（CMS 首页更新） */
export async function latestOne(source, page = 1) {
  const base = String(source.url || '').replace(/\/$/, '')
  const data = await requestJson(`${base}?ac=videolist&pg=${page}`)
  return mapRows(source, asList(data))
}

export async function searchAll(sources, keyword, { onSuccess, onFailure } = {}) {
  const jobs = sources.map(async (source) => {
    try {
      const list = await searchOne(source, keyword)
      onSuccess?.(source)
      return { source, list, error: null }
    } catch (e) {
      const msg = e?.errMsg || e?.message || '失败'
      onFailure?.(source, msg)
      return { source, list: [], error: msg }
    }
  })
  return Promise.all(jobs)
}

/** 从若干源拉最新更新，合并为热播 */
export async function fetchHot(sources, { limit = 24, perSource = 12 } = {}) {
  const pick = sources.slice(0, 4)
  const packs = await Promise.all(
    pick.map(async (source) => {
      try {
        const list = (await latestOne(source, 1)).slice(0, perSource)
        return list
      } catch (_) {
        return []
      }
    }),
  )
  const flat = packs.flat()
  // 交给外部 merge；这里先原样返回
  return flat.slice(0, limit * 2)
}

export async function fetchDetail(sourceUrl, vodId) {
  const base = String(sourceUrl || '').replace(/\/$/, '')
  const data = await requestJson(`${base}?ac=videolist&ids=${encodeURIComponent(vodId)}`)
  const item = asList(data)[0]
  if (!item) throw new Error('未找到详情')
  return {
    vodId: String(item.vod_id ?? vodId),
    name: item.vod_name || '未命名',
    pic: item.vod_pic || '',
    remarks: item.vod_remarks || '',
    year: item.vod_year || '',
    area: item.vod_area || '',
    actor: item.vod_actor || '',
    director: item.vod_director || '',
    content: (item.vod_content || '').replace(/<[^>]+>/g, ''),
    type: item.type_name || '',
    groups: parsePlayGroups(item),
  }
}
