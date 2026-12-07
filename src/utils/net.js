/** 浏览器预览走本地代理，避开 CORS。App 真机直连。 */
export function shouldProxy(url) {
  if (!/^https?:\/\//i.test(url)) return false
  try {
    if (typeof location === 'undefined') return false
    const host = location.hostname || ''
    const port = String(location.port || '')
    if (host === 'localhost' || host === '127.0.0.1') return true
    if (port === '5173') return true
    return false
  } catch (_) {
    return false
  }
}

export function toProxy(url) {
  if (!shouldProxy(url)) return url
  return `/cms-proxy?url=${encodeURIComponent(url)}`
}

export function unwrapProxy(url) {
  try {
    const u = new URL(url, typeof location !== 'undefined' ? location.origin : 'http://127.0.0.1')
    if (u.pathname.endsWith('/cms-proxy')) return u.searchParams.get('url') || url
  } catch (_) {}
  return url
}

export function resolveAbs(ref, base) {
  try {
    return new URL(ref, base).href
  } catch (_) {
    return ref
  }
}

export async function fetchText(url) {
  const finalUrl = toProxy(url)
  if (typeof fetch === 'function' && shouldProxy(url)) {
    const res = await fetch(finalUrl)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.text()
  }
  return new Promise((resolve, reject) => {
    uni.request({
      url: finalUrl,
      method: 'GET',
      timeout: 20000,
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(String(res.data ?? ''))
        else reject(new Error(`HTTP ${res.statusCode}`))
      },
      fail: (err) => reject(err || new Error('network fail')),
    })
  })
}
