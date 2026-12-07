<script setup>
import { onLaunch, onShow } from '@dcloudio/uni-app'
import { initTheme } from './utils/theme.js'

onLaunch(() => {
  initTheme()
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/static/sw.js').catch(() => {})
  }
})

onShow(() => {
  initTheme()
})
</script>

<style>
page {
  background: var(--bg, #0b0b0f);
  color: var(--text, #fff);
  height: 100%;
}
</style>
