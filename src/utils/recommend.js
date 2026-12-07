import { toProxy, shouldProxy } from './net.js'

async function getJson(url) {
  const finalUrl = toProxy(url)
  if (shouldProxy(url) && typeof fetch === 'function') {
    const res = await fetch(finalUrl)
    const text = await res.text()
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return JSON.parse(text)
  }
  return new Promise((resolve, reject) => {
    uni.request({
      url: finalUrl,
      method: 'GET',
      timeout: 15000,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(typeof res.data === 'string' ? JSON.parse(res.data) : res.data)
          } catch (e) {
            reject(new Error('响应不是 JSON'))
          }
        } else reject(new Error(`HTTP ${res.statusCode}`))
      },
      fail: (err) => reject(err || new Error('network fail')),
    })
  })
}

function mapDouban(subjects, channel) {
  return (subjects || []).map((s) => ({
    key: `db-${s.id}`,
    name: s.title,
    pic: String(s.cover || '').replace(/\\/g, ''),
    remarks: s.rate ? `${s.rate} 分` : '',
    type: channel,
    channel: 'douban',
    sources: [],
  }))
}

export const DOUBAN_TAGS = [
  { id: 'movie-hot', name: '热门电影', type: 'movie', tag: '热门' },
  { id: 'movie-new', name: '最新电影', type: 'movie', tag: '最新' },
  { id: 'movie-score', name: '高分电影', type: 'movie', tag: '豆瓣高分' },
  { id: 'tv-hot', name: '热门剧集', type: 'tv', tag: '热门' },
  { id: 'tv-domestic', name: '国产剧', type: 'tv', tag: '国产剧' },
  { id: 'tv-variety', name: '综艺', type: 'tv', tag: '综艺' },
  { id: 'tv-anime', name: '动漫', type: 'tv', tag: '动漫' },
]

export const BOARD_TAGS = [
  { id: 'board-movie', name: '电影热门', type: 'movie', tag: '热门' },
  { id: 'board-cn', name: '华语电影', type: 'movie', tag: '华语' },
  { id: 'board-west', name: '欧美电影', type: 'movie', tag: '欧美' },
  { id: 'board-tv', name: '电视剧', type: 'tv', tag: '热门' },
  { id: 'board-jp', name: '日剧', type: 'tv', tag: '日本' },
  { id: 'board-kr', name: '韩剧', type: 'tv', tag: '韩国' },
]

export async function fetchDouban({ type = 'movie', tag = '热门', limit = 30 } = {}) {
  const q = new URLSearchParams({
    type,
    tag,
    sort: 'recommend',
    page_limit: String(limit),
    page_start: '0',
  })
  const data = await getJson(`https://movie.douban.com/j/search_subjects?${q}`)
  return mapDouban(data.subjects, `${type}/${tag}`)
}

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export async function fetchBangumi(weekday = new Date().getDay()) {
  const data = await getJson('https://api.bgm.tv/calendar')
  if (!Array.isArray(data)) throw new Error('Bangumi 返回异常')
  const day = data.find((d) => Number(d?.weekday?.id) === Number(weekday)) || data[0]
  const items = day?.items || []
  return items.map((it) => ({
    key: `bgm-${it.id}`,
    name: it.name_cn || it.name,
    pic: it.images?.large || it.images?.common || '',
    remarks: it.rating?.score ? `${it.rating.score} 分` : (WEEK[weekday] || ''),
    type: 'Bangumi',
    channel: 'bangumi',
    sources: [],
  }))
}

export function bangumiWeekdays() {
  return WEEK.map((name, id) => ({ id, name }))
}
