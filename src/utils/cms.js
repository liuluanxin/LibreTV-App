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

function scorePlayGroup(from, sampleUrl) {
  const f = String(from || '').toLowerCase()
  const u = String(sampleUrl || '').toLowerCase()
  let score = 0
  if (/m3u8/.test(f) || /\.m3u8(\?|$)/.test(u)) score += 100
  if (/yun|share|player|解析/.test(f) && !/m3u8/.test(f)) score -= 20
  if (/jisuzyv\.com|wujinapi|apiyhzy|fengbao\d*\.com/.test(u)) score -= 40
  return score
}

/** 同名片源排序：优先更可能播得动的源 */
export function scoreSource(source) {
  const id = String(source?.sourceId || source?.id || '').toLowerCase()
  const name = String(source?.sourceName || source?.name || '').toLowerCase()
  const url = String(source?.sourceUrl || source?.url || '').toLowerCase()
  let score = 0
  if (/lzi|量子|hongniu|红牛|^hn$|guangsu|光速|suoni|索尼|wolong|卧龙|apibdzy|百度/.test(`${id} ${name} ${url}`)) score += 50
  if (/bfzy|非凡|fengbao/.test(`${id} ${name} ${url}`)) score -= 10
  if (/jszy|极速|jisuzyv|wujin|无尽|apiyhzy|樱花/.test(`${id} ${name} ${url}`)) score -= 80
  return score
}

export function sortSources(list) {
  return [...(list || [])].sort((a, b) => scoreSource(b) - scoreSource(a))
}

/** 解析 vod_play_url / vod_play_from；优先把 m3u8 线路排前面。 */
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
  groups.sort((a, b) => scorePlayGroup(b.from, b.episodes[0]?.url) - scorePlayGroup(a.from, a.episodes[0]?.url))
  return groups
}

/** 同一集在其他线路上的备选地址 */
export function altEpisodeUrls(groups, groupIndex, epIndex) {
  const out = []
  const seen = new Set()
  const order = [groupIndex, ...groups.map((_, i) => i).filter((i) => i !== groupIndex)]
  for (const gi of order) {
    const ep = groups[gi]?.episodes?.[epIndex]
    if (!ep?.url || seen.has(ep.url)) continue
    seen.add(ep.url)
    out.push({ from: groups[gi].from, url: ep.url, name: ep.name })
  }
  return out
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

/**
 * 首页分类树（最多三级）。
 * key：界面选中用；id：有值则可拉片；仅分组节点无 id。
 */
export const HOME_CATEGORIES = [
  { key: 'hot', id: 'hot', name: '热播' },
  {
    key: 'movie',
    id: 'movie',
    name: '电影',
    children: [
      { key: 'movie_all', id: 'movie', name: '全部' },
      {
        key: 'movie_genre',
        name: '类型',
        children: [
          { key: 'action', id: 'action', name: '动作' },
          { key: 'comedy', id: 'comedy', name: '喜剧' },
          { key: 'romance', id: 'romance', name: '爱情' },
          { key: 'scifi', id: 'scifi', name: '科幻' },
          { key: 'horror', id: 'horror', name: '恐怖' },
          { key: 'war', id: 'war', name: '战争' },
          { key: 'drama_film', id: 'drama_film', name: '剧情' },
          { key: 'crime', id: 'crime', name: '犯罪' },
          { key: 'wuxia', id: 'wuxia', name: '武侠' },
        ],
      },
      {
        key: 'movie_topic',
        name: '专题',
        children: [
          { key: 'doc', id: 'doc', name: '纪录' },
          { key: 'explain', id: 'explain', name: '解说' },
          { key: 'trailer', id: 'trailer', name: '预告' },
        ],
      },
    ],
  },
  {
    key: 'tv',
    id: 'tv',
    name: '电视剧',
    children: [
      { key: 'tv_all', id: 'tv', name: '全部' },
      {
        key: 'tv_asia',
        name: '华语/亚洲',
        children: [
          { key: 'cn_tv', id: 'cn_tv', name: '国产' },
          { key: 'hk_tv', id: 'hk_tv', name: '港剧' },
          { key: 'tw_tv', id: 'tw_tv', name: '台剧' },
          { key: 'kr_tv', id: 'kr_tv', name: '韩剧' },
          { key: 'jp_tv', id: 'jp_tv', name: '日剧' },
          { key: 'th_tv', id: 'th_tv', name: '泰剧' },
        ],
      },
      {
        key: 'tv_west',
        name: '欧美/海外',
        children: [
          { key: 'us_tv', id: 'us_tv', name: '美剧' },
          { key: 'overseas_tv', id: 'overseas_tv', name: '海外' },
        ],
      },
    ],
  },
  {
    key: 'variety',
    id: 'variety',
    name: '综艺',
    children: [
      { key: 'variety_all', id: 'variety', name: '全部' },
      {
        key: 'variety_region',
        name: '地区',
        children: [
          { key: 'cn_variety', id: 'cn_variety', name: '大陆' },
          { key: 'hk_variety', id: 'hk_variety', name: '港台' },
          { key: 'kr_variety', id: 'kr_variety', name: '日韩' },
          { key: 'us_variety', id: 'us_variety', name: '欧美' },
        ],
      },
    ],
  },
  {
    key: 'anime',
    id: 'anime',
    name: '动漫',
    children: [
      { key: 'anime_all', id: 'anime', name: '全部' },
      {
        key: 'anime_region',
        name: '地区',
        children: [
          { key: 'cn_anime', id: 'cn_anime', name: '国产' },
          { key: 'jp_anime', id: 'jp_anime', name: '日韩' },
          { key: 'us_anime', id: 'us_anime', name: '欧美' },
        ],
      },
    ],
  },
  {
    key: 'more',
    name: '更多',
    children: [
      { key: 'short', id: 'short', name: '短剧' },
      {
        key: 'sport_g',
        id: 'sport',
        name: '体育',
        children: [
          { key: 'sport_all', id: 'sport', name: '全部' },
          { key: 'football', id: 'football', name: '足球' },
          { key: 'basketball', id: 'basketball', name: '篮球' },
          { key: 'tennis', id: 'tennis', name: '网球' },
        ],
      },
      { key: 'doc_more', id: 'doc', name: '纪录片' },
      { key: 'explain_more', id: 'explain', name: '电影解说' },
      { key: 'trailer_more', id: 'trailer', name: '预告片' },
    ],
  },
]

function walk(nodes, fn, trail = []) {
  for (const n of nodes || []) {
    const path = [...trail, n]
    if (fn(n, path) === false) return false
    if (n.children?.length && walk(n.children, fn, path) === false) return false
  }
  return true
}

export function findNodeByKey(key) {
  let hit = null
  walk(HOME_CATEGORIES, (n) => {
    if (n.key === key) {
      hit = n
      return false
    }
  })
  return hit
}

export function pathByKey(key) {
  let hit = null
  walk(HOME_CATEGORIES, (n, path) => {
    if (n.key === key) {
      hit = path
      return false
    }
  })
  return hit || []
}

/** 取节点下第一个可拉片的叶子（含自身） */
export function firstFetchNode(node) {
  if (!node) return null
  if (node.id && !node.children?.length) return node
  if (node.id && node.children?.length) {
    // 有 id 的分组也可直接拉，但优先进子级「全部」
    const all = node.children.find((c) => c.name === '全部' && c.id)
    if (all) return all
  }
  for (const c of node.children || []) {
    const leaf = firstFetchNode(c)
    if (leaf) return leaf
  }
  return node.id ? node : null
}

export function findHomeCategory(id) {
  let hit = null
  walk(HOME_CATEGORIES, (n) => {
    if (n.id === id && (!hit || !n.children?.length)) {
      hit = n
      if (!n.children?.length) return false
    }
  })
  return hit
}

export function parentOfCategory(id) {
  let hit = null
  walk(HOME_CATEGORIES, (n, path) => {
    if (n.id === id && path.length >= 2) {
      hit = path[0]
      return false
    }
  })
  return hit
}

const CATEGORY_RULES = {
  movie: {
    root: (n) => /电影/.test(n) && !/解说|预告/.test(n),
    any: (n) => /电影|动作片|喜剧片|爱情片|科幻片|恐怖片|战争片|剧情片|奇幻片|悬疑片|犯罪片|冒险片|武侠片|古装片/.test(n)
      && !/解说|预告|动漫|动画|理论|伦理|纪录/.test(n),
    skip: (n) => /解说|预告|动漫|动画|综艺|体育|短剧|理论|伦理|写真|纪录/.test(n),
  },
  action: {
    root: () => false,
    any: (n) => /动作片|动作/.test(n),
    skip: (n) => /剧|综艺|动漫|短剧/.test(n) && !/动作片/.test(n),
  },
  comedy: {
    root: () => false,
    any: (n) => /喜剧片|喜剧/.test(n),
    skip: (n) => /剧|综艺|动漫|短剧/.test(n) && !/喜剧片/.test(n),
  },
  romance: {
    root: () => false,
    any: (n) => /爱情片|爱情/.test(n),
    skip: (n) => /剧|综艺|动漫|短剧/.test(n) && !/爱情片/.test(n),
  },
  scifi: {
    root: () => false,
    any: (n) => /科幻片|科幻|奇幻片/.test(n),
    skip: (n) => /剧|综艺|动漫|短剧/.test(n) && !/科幻片|奇幻片/.test(n),
  },
  horror: {
    root: () => false,
    any: (n) => /恐怖片|惊悚片|恐怖/.test(n),
    skip: (n) => /剧|综艺|动漫|短剧/.test(n) && !/恐怖片|惊悚片/.test(n),
  },
  war: {
    root: () => false,
    any: (n) => /战争片|战争/.test(n),
    skip: (n) => /剧|综艺|动漫|短剧/.test(n) && !/战争片/.test(n),
  },
  drama_film: {
    root: () => false,
    any: (n) => /剧情片/.test(n),
    skip: (n) => /连续剧|电视剧|综艺|动漫|短剧/.test(n),
  },
  crime: {
    root: () => false,
    any: (n) => /犯罪片|犯罪|悬疑片|悬疑/.test(n),
    skip: (n) => /连续剧|电视剧|综艺|动漫|短剧/.test(n),
  },
  wuxia: {
    root: () => false,
    any: (n) => /武侠片|武侠|古装片|古装/.test(n),
    skip: (n) => /连续剧|电视剧|综艺|动漫|短剧/.test(n),
  },
  tv: {
    root: (n) => /连续剧|电视剧/.test(n),
    any: (n) => /国产剧|港台剧|香港剧|台湾剧|韩国剧|日本剧|日剧|欧美剧|海外剧|泰国剧|英美剧|大陆剧/.test(n),
    skip: (n) => /短剧|电影|综艺|动漫|动画/.test(n),
  },
  cn_tv: {
    root: () => false,
    any: (n) => /国产剧|大陆剧|内地剧/.test(n),
    skip: (n) => /短剧|电影|综艺|动漫/.test(n),
  },
  kr_tv: {
    root: () => false,
    any: (n) => /韩国剧|韩剧|韩系/.test(n),
    skip: (n) => /短剧|电影|综艺|动漫/.test(n),
  },
  us_tv: {
    root: () => false,
    any: (n) => /欧美剧|美剧|英美剧|西剧/.test(n),
    skip: (n) => /短剧|电影|综艺|动漫|韩国|日本|港|台/.test(n),
  },
  jp_tv: {
    root: () => false,
    any: (n) => /日本剧|日剧/.test(n),
    skip: (n) => /短剧|电影|综艺|动漫/.test(n),
  },
  hk_tv: {
    root: () => false,
    any: (n) => /香港剧|港剧|港台剧/.test(n) && !/台湾/.test(n),
    skip: (n) => /短剧|电影|综艺|动漫|台湾/.test(n),
  },
  tw_tv: {
    root: () => false,
    any: (n) => /台湾剧|台剧/.test(n),
    skip: (n) => /短剧|电影|综艺|动漫/.test(n),
  },
  th_tv: {
    root: () => false,
    any: (n) => /泰国剧|泰剧/.test(n),
    skip: (n) => /短剧|电影|综艺|动漫/.test(n),
  },
  overseas_tv: {
    root: () => false,
    any: (n) => /海外剧|新加坡剧|其他剧/.test(n),
    skip: (n) => /短剧|电影|综艺|动漫|国产|韩国|日本|香港|台湾|欧美|泰国/.test(n),
  },
  variety: {
    root: (n) => /综艺/.test(n),
    any: (n) => /综艺/.test(n),
    skip: () => false,
  },
  cn_variety: {
    root: () => false,
    any: (n) => /大陆综艺|内地综艺|国产综艺/.test(n),
    skip: () => false,
  },
  hk_variety: {
    root: () => false,
    any: (n) => /港台综艺|香港综艺|台湾综艺/.test(n),
    skip: () => false,
  },
  kr_variety: {
    root: () => false,
    any: (n) => /日韩综艺|韩国综艺|日本综艺/.test(n),
    skip: () => false,
  },
  us_variety: {
    root: () => false,
    any: (n) => /欧美综艺|欧美|西方综艺/.test(n) && /综艺/.test(n),
    skip: () => false,
  },
  anime: {
    root: (n) => /动漫|动画/.test(n),
    any: (n) => /动漫|动画/.test(n),
    skip: (n) => /电影/.test(n) && !/动漫|动画/.test(n),
  },
  cn_anime: {
    root: () => false,
    any: (n) => /国产动漫|大陆动漫|国漫/.test(n),
    skip: () => false,
  },
  jp_anime: {
    root: () => false,
    any: (n) => /日韩动漫|日本动漫|韩国动漫|日漫/.test(n),
    skip: () => false,
  },
  us_anime: {
    root: () => false,
    any: (n) => /欧美动漫|美国动漫|西方动漫/.test(n),
    skip: () => false,
  },
  doc: {
    root: () => false,
    any: (n) => /纪录/.test(n),
    skip: (n) => /解说|预告|理论|伦理/.test(n),
  },
  short: {
    root: (n) => /短剧/.test(n),
    any: (n) => /短剧|微短剧|竖屏剧/.test(n),
    skip: () => false,
  },
  sport: {
    root: (n) => /体育|赛事/.test(n),
    any: (n) => /体育|足球|篮球|网球|斯诺克|赛事/.test(n),
    skip: (n) => /电影|剧|综艺|动漫/.test(n),
  },
  football: {
    root: () => false,
    any: (n) => /足球/.test(n),
    skip: () => false,
  },
  basketball: {
    root: () => false,
    any: (n) => /篮球/.test(n),
    skip: () => false,
  },
  tennis: {
    root: () => false,
    any: (n) => /网球|斯诺克/.test(n),
    skip: () => false,
  },
  trailer: {
    root: () => false,
    any: (n) => /预告片|预告/.test(n),
    skip: () => false,
  },
  explain: {
    root: () => false,
    any: (n) => /电影解说|解说/.test(n),
    skip: (n) => /理论|伦理/.test(n),
  },
}

const classCache = new Map()

async function loadClasses(source) {
  const base = String(source.url || '').replace(/\/$/, '')
  if (classCache.has(base)) return classCache.get(base)
  const data = await requestJson(`${base}?ac=list`)
  const rows = Array.isArray(data?.class) ? data.class : []
  const classes = rows.map((c) => ({
    id: String(c.type_id ?? ''),
    pid: String(c.type_pid ?? '0'),
    name: String(c.type_name || ''),
  })).filter((c) => c.id)
  classCache.set(base, classes)
  return classes
}

function matchTypeIds(classes, catId) {
  const rule = CATEGORY_RULES[catId]
  if (!rule) return []
  const ids = new Set()
  const roots = classes.filter((c) => c.pid === '0' && rule.root(c.name))
  const queue = []
  for (const root of roots) {
    ids.add(root.id)
    queue.push(root.id)
  }
  while (queue.length) {
    const pid = queue.shift()
    for (const c of classes) {
      if (c.pid !== pid || ids.has(c.id)) continue
      if (rule.skip(c.name)) continue
      ids.add(c.id)
      queue.push(c.id)
    }
  }
  if (!ids.size) {
    for (const c of classes) {
      if (rule.any(c.name) && !rule.skip(c.name)) ids.add(c.id)
    }
  }
  const picked = classes.filter((c) => ids.has(c.id))
  const children = picked.filter((c) => c.pid !== '0')
  return (children.length ? children : picked).slice(0, 6).map((c) => c.id)
}

async function latestByType(source, typeId) {
  const base = String(source.url || '').replace(/\/$/, '')
  const data = await requestJson(`${base}?ac=videolist&t=${encodeURIComponent(typeId)}&pg=1`)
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
  return packs.flat().slice(0, limit * 2)
}

/** 按首页分类拉片。热播走最新更新，其它分类按各源自己的分类名匹配。 */
export async function fetchCategory(sources, catId, { limit = 24, perSource = 16 } = {}) {
  if (!catId || catId === 'hot') return fetchHot(sources, { limit, perSource })
  const pick = sources.slice(0, 4)
  const packs = await Promise.all(
    pick.map(async (source) => {
      try {
        const classes = await loadClasses(source)
        const typeIds = matchTypeIds(classes, catId)
        if (!typeIds.length) return []
        const lists = await Promise.all(typeIds.map((id) => latestByType(source, id).catch(() => [])))
        const out = []
        for (const list of lists) out.push(...list.slice(0, 6))
        return out.slice(0, perSource)
      } catch (_) {
        return []
      }
    }),
  )
  return packs.flat().slice(0, limit * 2)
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
