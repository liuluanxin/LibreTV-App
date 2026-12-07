/** 内置点播源（Apple CMS）。可在设置页开关，也可改这份默认列表。 */
export const DEFAULT_SOURCES = [
  { id: 'bfzy', name: '非凡影视', url: 'https://bfzyapi.com/api.php/provide/vod', enabled: true },
  { id: 'lzi', name: '量子资源', url: 'https://cj.lziapi.com/api.php/provide/vod', enabled: true },
  { id: 'hn', name: '红牛资源', url: 'https://www.hongniuzy2.com/api.php/provide/vod', enabled: true },
  // 极速 CDN（vv.jisuzyv.com）当前对本机常返回 444/断开，默认关闭
  { id: 'js', name: '极速资源', url: 'https://jszyapi.com/api.php/provide/vod', enabled: false },
  // 无尽/樱花当前对本机直连常返回 403，默认关闭，避免刷红和控制台噪音
  { id: 'wj', name: '无尽资源', url: 'https://api.wujinapi.me/api.php/provide/vod', enabled: false },
  { id: 'gs', name: '光速资源', url: 'https://api.guangsuapi.com/api.php/provide/vod', enabled: true },
  { id: 'sn', name: '索尼资源', url: 'https://suoniapi.com/api.php/provide/vod', enabled: true },
  { id: 'wl', name: '卧龙资源', url: 'https://collect.wolongzyw.com/api.php/provide/vod', enabled: true },
  { id: 'yh', name: '樱花资源', url: 'https://m3u8.apiyhzy.com/api.php/provide/vod', enabled: false },
  { id: 'bd', name: '百度资源', url: 'https://api.apibdzy.com/api.php/provide/vod', enabled: true },
  { id: 'uk', name: 'U酷资源', url: 'https://api.ukuapi.com/api.php/provide/vod', enabled: false },
  { id: 'sd', name: '闪电资源', url: 'https://sdzyapi.com/api.php/provide/vod', enabled: false },
  { id: 'zd', name: '最大资源', url: 'https://api.zuidapi.com/api.php/provide/vod', enabled: false },
  { id: 'mt', name: '茅台资源', url: 'https://caiji.maotaizy.cc/api.php/provide/vod', enabled: false },
  { id: 'mz', name: '魔爪资源', url: 'https://mozhuazy.com/api.php/provide/vod', enabled: false },
  { id: 'jy', name: '金鹰资源', url: 'https://jyzyapi.com/provide/vod', enabled: false },
  { id: 'ww', name: '旺旺短剧', url: 'https://wwzy.tv/api.php/provide/vod', enabled: false },
  { id: 'hy', name: '虎牙资源', url: 'https://www.huyaapi.com/api.php/provide/vod', enabled: false },
]

export const SOURCES_KEY = 'vod_sources_v1'
