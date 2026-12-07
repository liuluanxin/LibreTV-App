<template>
  <view
    class="art-root"
    :change:prop="art.onCmd"
  />
</template>

<script>
export default {
  // prop / change:prop 走 fallthrough，供 renderjs 读取
  inheritAttrs: true,
  methods: {
    onArtTime(e) { this.$emit('time', e) },
    onArtEnded() { this.$emit('ended') },
    onArtReady(e) { this.$emit('ready', e) },
    onArtError(e) { this.$emit('error', e) },
    onArtBoost(e) { this.$emit('boost', e) },
    onArtRate(e) { this.$emit('rate', e) },
  },
}
</script>

<script module="art" lang="renderjs">
import ArtplayerModule from 'artplayer'
import { attachHls, isProbablyHls } from '../utils/player-engine.js'
import { toProxy } from '../utils/net.js'

const Artplayer = ArtplayerModule?.default || ArtplayerModule
Artplayer.PLAYBACK_RATE = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]

const bags = new WeakMap()

function bag(el) {
  let b = bags.get(el)
  if (!b) {
    b = {
      player: null,
      owner: null,
      latest: {},
      src: '',
      loadToken: 0,
      holdTimer: null,
      baseRate: 1,
      holdBound: false,
      boosting: false,
    }
    bags.set(el, b)
  }
  return b
}

function rootEl(ownerInstance) {
  return ownerInstance && ownerInstance.$el ? ownerInstance.$el : null
}

/** ArtPlayer 只接受原生 div；uni-view 里再挂一层 host。 */
function ensureHost(el) {
  let host = el.querySelector?.(':scope > .art-host')
  if (!host) {
    // 兼容不支持 :scope 的 WebView
    host = Array.from(el.children || []).find((n) => n.classList?.contains('art-host'))
  }
  if (!host) {
    host = document.createElement('div')
    host.className = 'art-host'
    host.style.cssText = 'width:100%;height:100%;position:relative;background:#000;'
    el.appendChild(host)
  }
  return host
}

export default {
  methods: {
    onCmd(cmd, _old, ownerInstance) {
      if (!cmd || !cmd.type) return
      const el = rootEl(ownerInstance)
      if (!el) return
      const b = bag(el)
      b.owner = ownerInstance
      b.latest = { ...b.latest, ...cmd }
      if (cmd.type === 'load') this.load(el, cmd)
      else if (cmd.type === 'rate') this.setRate(el, cmd.rate)
      else if (cmd.type === 'seek') this.seek(el, cmd.time)
      else if (cmd.type === 'play') b.player?.play()
      else if (cmd.type === 'pause') b.player?.pause()
      else if (cmd.type === 'toggle') {
        if (!b.player) return
        if (b.player.playing) b.player.pause()
        else b.player.play()
      }
      else if (cmd.type === 'fullscreen' && b.player) {
        b.player.fullscreen = !b.player.fullscreen
      }
      else if (cmd.type === 'volume' && b.player) {
        b.player.volume = Math.max(0, Math.min(1, Number(cmd.volume) || 0))
      }
      else if (cmd.type === 'destroy') this.destroy(el)
    },
    async load(el, cmd) {
      if (!cmd.url) return
      const b = bag(el)
      const token = (b.loadToken = (b.loadToken || 0) + 1)
      b.baseRate = Number(cmd.rate) || 1
      if (b.player && (cmd.force || b.src !== cmd.url)) this.destroy(el)
      if (b.player) {
        b.player.playbackRate = b.baseRate
        return
      }
      b.src = cmd.url
      const useHls = isProbablyHls(cmd.url)
      const player = new Artplayer({
        container: ensureHost(el),
        url: useHls ? cmd.url : toProxy(cmd.url),
        type: useHls ? 'm3u8' : 'video',
        // 等 HLS 清单就绪再播，避免 "no supported sources"
        autoplay: !useHls,
        lang: 'zh-cn',
        playbackRate: true,
        setting: true,
        hotkey: true,
        pip: true,
        fullscreen: true,
        fullscreenWeb: true,
        mutex: true,
        isLive: !!cmd.live,
        theme: '#c4a574',
        moreVideoAttr: {
          playsInline: true,
          'webkit-playsinline': true,
        },
        customType: {
          m3u8: (video, url, art) => this.mountHls(el, video, url, art),
        },
      })
      if (token !== b.loadToken) {
        try { player.destroy(true) } catch (_) {}
        return
      }
      b.player = player
      player.on('video:timeupdate', () => {
        b.owner?.callMethod('onArtTime', {
          currentTime: player.currentTime || 0,
          duration: player.duration || 0,
        })
      })
      player.on('video:ended', () => b.owner?.callMethod('onArtEnded'))
      player.on('video:ratechange', () => {
        if (b.boosting) return
        b.baseRate = player.playbackRate || b.baseRate
        b.owner?.callMethod('onArtRate', { rate: b.baseRate })
      })
      // 吞掉源未就绪时的 play() 异常，避免控制台 Uncaught NotSupportedError
      const video = player.template?.$video
      if (video) {
        const rawPlay = video.play.bind(video)
        video.play = () => Promise.resolve(rawPlay()).catch(() => {})
      }
      player.on('ready', () => {
        player.playbackRate = b.baseRate
        this.bindHold(el)
        b.owner?.callMethod('onArtReady', { duration: player.duration || 0 })
      })
      player.on('error', () => b.owner?.callMethod('onArtError', { message: '播放失败' }))
    },
    async mountHls(el, video, url, art) {
      const b = bag(el)
      if (art.hls) {
        try { art.hls.destroy() } catch (_) {}
        art.hls = null
      }
      try {
        const hls = await attachHls(video, url, {
          adFilter: b.latest.adFilter !== false,
          segCache: b.latest.segCache !== false,
        })
        if (!hls) {
          video.src = toProxy(url)
          try { await video.play() } catch (_) {}
          return
        }
        art.hls = hls
        art.once('destroy', () => {
          try { hls.destroy() } catch (_) {}
        })
        try {
          art.loading.show = false
          await art.play()
        } catch (_) {}
      } catch (e) {
        b.owner?.callMethod('onArtError', { message: e?.message || '这条线路播放失败，请换线路' })
      }
    },
    bindHold(el) {
      const b = bag(el)
      const node = b.player?.template?.$player
      if (!node || b.holdBound) return
      b.holdBound = true
      const start = () => {
        clearTimeout(b.holdTimer)
        b.holdTimer = setTimeout(() => {
          if (!b.player) return
          b.boosting = true
          b.player.playbackRate = 3
          b.owner?.callMethod('onArtBoost', { on: true })
        }, 280)
      }
      const end = () => {
        clearTimeout(b.holdTimer)
        if (!b.player || !b.boosting) return
        b.boosting = false
        b.player.playbackRate = b.baseRate
        b.owner?.callMethod('onArtBoost', { on: false })
      }
      node.addEventListener('touchstart', start, { passive: true })
      node.addEventListener('touchend', end)
      node.addEventListener('touchcancel', end)
      node.addEventListener('mousedown', start)
      node.addEventListener('mouseup', end)
      node.addEventListener('mouseleave', end)
    },
    setRate(el, r) {
      const b = bag(el)
      b.baseRate = Number(r) || 1
      if (b.player && !b.boosting) b.player.playbackRate = b.baseRate
    },
    seek(el, t) {
      const b = bag(el)
      if (b.player) b.player.currentTime = Number(t) || 0
    },
    destroy(el) {
      const b = bag(el)
      clearTimeout(b.holdTimer)
      b.boosting = false
      b.holdBound = false
      b.src = ''
      if (b.player) {
        try { b.player.destroy(true) } catch (_) {}
        b.player = null
      }
    },
  },
}
</script>

<style scoped>
.art-root {
  width: 100%;
  height: 56.27vw;
  min-height: 220px;
  background: #000;
}
</style>
