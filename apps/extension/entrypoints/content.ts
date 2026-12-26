import { defineContentScript } from 'wxt/utils/define-content-script'
import { inspectPage, isExcluded } from '@router/merchants'
import type { Display, Reply } from '../lib/state'

export default defineContentScript({
  matches: ['https://*/*', 'http://*/*'],
  runAt: 'document_idle',
  allFrames: false,
  main(ctx) {
    let root: HTMLElement | undefined,
      previous = '',
      current = '',
      timer = 0,
      revision = 0
    const remove = () => {
      root?.remove()
      root = undefined
      current = ''
    }
    function paint(display?: Display) {
      if (isExcluded(location.href) || !display) {
        remove()
        return
      }
      const sig = JSON.stringify(display)
      if (sig === current && root?.isConnected) return
      remove()
      current = sig
      root = document.createElement('aside')
      root.setAttribute('data-card-router', '')
      root.style.cssText =
        'all:initial!important;position:fixed!important;bottom:16px!important;left:16px!important;z-index:2147483646!important'
      const shadow = root.attachShadow({ mode: 'closed' })
      const style = document.createElement('style')
      style.textContent =
        'section{box-sizing:border-box;font:14px/1.4 system-ui,sans-serif;color:#f7fffb;background:#133b35;padding:16px 36px 16px 18px;border-radius:15px;width:min(302px,calc(100vw - 32px));box-shadow:0 6px 28px #091c2333}small{color:#c6efbe;font-weight:650;font-size:11px;letter-spacing:1.3px}strong{font-size:17px;display:block;margin:6px 0}p{margin:4px 0;font-size:12px;color:#e1f0e9}button{position:absolute;right:8px;top:8px;color:white;font:20px system-ui;background:none;border:0;cursor:pointer;padding:3px 8px}button:focus-visible{outline:2px solid white}'
      const box = document.createElement('section')
      box.setAttribute('aria-label', 'Card Router')
      const line = (tag: string, text: string) => {
        const el = document.createElement(tag)
        el.textContent = text
        box.append(el)
        return el
      }
      line('small', 'CARD ROUTER   /   ESTIMATE')
      const total = display.value == null ? '' : ' · $' + (display.value / 100).toFixed(2)
      line('strong', `Use ${display.alias} · ${Number(display.netPct.toFixed(2))}%${total}`)
      if (display.warning || display.reason) line('p', display.warning || display.reason || '')
      const close = line('button', '×')
      close.setAttribute('aria-label', 'Dismiss suggestion')
      close.addEventListener('click', () => {
        remove()
        void chrome.runtime.sendMessage({ type: 'dismiss' })
      })
      shadow.append(style, box)
      // Switch corners if the default would cover an actionable control.
      document.documentElement.append(root)
      const bounds = root.getBoundingClientRect()
      if (
        [...document.querySelectorAll('button,[role="button"],input[type=submit]')].some((b) => {
          const r = b.getBoundingClientRect()
          return (
            r.width &&
            r.height &&
            r.left < bounds.right &&
            r.right > bounds.left &&
            r.top < bounds.bottom &&
            r.bottom > bounds.top
          )
        })
      ) {
        root.style.setProperty('bottom', 'auto', 'important')
        root.style.setProperty('top', '16px', 'important')
      }
    }
    async function inspect(force = false) {
      if (!ctx.isValid) return
      const value = inspectPage(location.href, document)
      const sig = JSON.stringify(value)
      if (!force && sig === previous) return
      if (!value) remove()
      previous = sig
      const rev = ++revision
      try {
        const reply: Reply = await chrome.runtime.sendMessage({ type: 'observe', value })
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
      void inspect(true)
    }
    chrome.runtime.onMessage.addListener((msg, sender) => {
      if (sender.id === chrome.runtime.id && msg.type === 'render') paint(msg.display)
    })
    ctx.addEventListener(window, 'focus', () => {
      if (previous && previous !== 'null') void inspect(true)
    })
    ctx.onInvalidated(() => {
      observer.disconnect()
      clearTimeout(timer)
      remove()
    })
    ctx.addEventListener(window, 'wxt:locationchange', updateRoute)
    ctx.addEventListener(window, 'pageshow', updateRoute)
    updateRoute()
  },
})
