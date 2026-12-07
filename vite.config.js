import { fileURLToPath, URL } from 'node:url'
import http from 'node:http'
import https from 'node:https'
import { defineConfig } from 'vite'
import Uni from '@uni-helper/plugin-uni'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

/** 本机开发代理专用：不校验上游证书。只影响这个 dev server，不改系统或公司网络。 */
function proxyHeaders(targetUrl) {
  const host = new URL(targetUrl).hostname
  const headers = {
    'user-agent': UA,
    accept: '*/*',
    referer: new URL(targetUrl).origin + '/',
  }
  if (/douban\.com$|doubanio\.com$/i.test(host)) {
    headers.referer = 'https://movie.douban.com/'
    headers.accept = 'application/json,text/plain,*/*'
  }
  if (/bgm\.tv$/i.test(host)) {
    headers.referer = 'https://bgm.tv/'
  }
  return headers
}

function proxyGet(targetUrl, redirects = 0) {
  return new Promise((resolve, reject) => {
    const lib = targetUrl.startsWith('https:') ? https : http
    const req = lib.get(
      targetUrl,
      {
        rejectUnauthorized: false,
        headers: proxyHeaders(targetUrl),
        timeout: 15000,
      },
      (up) => {
        const status = up.statusCode || 502
        const loc = up.headers.location
        if (loc && status >= 300 && status < 400 && redirects < 3) {
          up.resume()
          const next = new URL(loc, targetUrl).href
          proxyGet(next, redirects + 1).then(resolve, reject)
          return
        }
        const chunks = []
        up.on('data', (c) => chunks.push(c))
        up.on('end', () => {
          resolve({
            status,
            type: up.headers['content-type'] || 'application/json; charset=utf-8',
            body: Buffer.concat(chunks),
          })
        })
      },
    )
    req.on('timeout', () => req.destroy(new Error('upstream timeout')))
    req.on('error', reject)
  })
}

/** H5 本地开发：把采集站请求转到本机代理，避免浏览器 CORS */
function cmsProxyPlugin() {
  return {
    name: 'cms-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/cms-proxy')) return next()

        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.setHeader('access-control-allow-origin', '*')
          res.setHeader('access-control-allow-methods', 'GET,OPTIONS')
          res.setHeader('access-control-allow-headers', '*')
          res.end()
          return
        }

        try {
          const incoming = new URL(req.url, 'http://127.0.0.1')
          const target = incoming.searchParams.get('url')
          if (!target || !/^https?:\/\//i.test(target)) {
            res.statusCode = 400
            res.end('missing url')
            return
          }

          const upstream = await proxyGet(target)
          res.statusCode = upstream.status
          res.setHeader('content-type', upstream.type)
          res.setHeader('access-control-allow-origin', '*')
          res.setHeader('cache-control', 'no-store')
          res.end(upstream.body)
        } catch (err) {
          res.statusCode = 502
          res.setHeader('access-control-allow-origin', '*')
          res.end(String(err?.message || err))
        }
      })
    },
  }
}

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // 代理插件放前面，确保 /cms-proxy 优先被命中
  plugins: [cmsProxyPlugin(), Uni()],
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
})
