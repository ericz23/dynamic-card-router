import { defineContentScript } from 'wxt/utils/define-content-script'
import { scanPage, isExcluded } from '@router/merchants'
import type { Display, Reply } from '../lib/state'
import { mountSuggestion } from '../ui/suggestion'

export default defineContentScript({
  matches: ['https://*/*', 'http://*/*'],
  runAt: 'document_idle',
  allFrames: false,
  main(ctx) {
    if (location.hostname === 'accounts.google.com' || location.hostname.endsWith('.chromiumapp.org') ||
        location.pathname.startsWith('/api/auth/') ||
        (location.pathname === '/connect' && new URLSearchParams(location.search).has('challenge'))) return
    let panel: ReturnType<typeof mountSuggestion> | undefined
    let previous = ''
    let current = ''
    let timer = 0
    let revision = 0
    const remove = () => {
      panel?.host.remove()
      panel = undefined
      current = ''
    }
    function paint(display?: Display) {
      if (isExcluded(location.href) || !display) {
        remove()
        return
      }
      const sig = JSON.stringify(display)
      if (sig === current && panel?.host.isConnected) {
        panel.refresh()
        return
      }
      const keepFocus = document.activeElement === panel?.host
      remove()
      current = sig
      panel = mountSuggestion(display, () => {
        revision++
        remove()
        void chrome.runtime.sendMessage({ type: 'dismiss' })
      }, keepFocus)
    }
    async function inspect(force = false, routeChanged = false) {
      if (!ctx.isValid) return
      const value = scanPage(location.href, document)
      const sig = JSON.stringify(value)
      if (!force && sig === previous) return
      if (!value || value === 'lookup') remove()
      previous = sig
      const rev = ++revision
      try {
        const reply: Reply = await chrome.runtime.sendMessage({ type: 'observe', value, routeChanged })
        if (rev === revision) paint(reply?.display)
      } catch {
        remove()
      }
    }
    function schedule() {
      if (timer || !ctx.isValid) return
      timer = window.setTimeout(() => {
        timer = 0
        void inspect()
      }, 90)
    }
    const observer = new MutationObserver(schedule)
    const updateRoute = () => {
      observer.disconnect()
      if (!isExcluded(location.href))
        observer.observe(document.body ?? document.documentElement, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: [
            'hidden',
            'inert',
            'data-test',
            'aria-hidden',
            'data-order-total',
            'data-testid',
            'title',
          ],
        })
      void inspect(true, true)
    }
    chrome.runtime.onMessage.addListener((msg, sender) => {
      if (sender.id === chrome.runtime.id && msg.type === 'render') {
        revision++
        paint(msg.display)
      }
    })
    ctx.addEventListener(window, 'focus', () => {
      if (previous && previous !== 'null') void inspect(true)
    })
    ctx.onInvalidated(() => {
      observer.disconnect()
      clearTimeout(timer)
      remove()
    })
    // WXT's Navigation API watcher fires during "navigate", while location
    // still names the old store. Read the committed route instead, even when
    // a single-page checkout changes sellers without changing its markup.
    const navigation = (window as Window & { navigation?: EventTarget }).navigation
    if (navigation) ctx.addEventListener(navigation, 'currententrychange', updateRoute)
    else ctx.addEventListener(window, 'wxt:locationchange', updateRoute)
    ctx.addEventListener(window, 'pageshow', updateRoute)
    updateRoute()
  },
})
