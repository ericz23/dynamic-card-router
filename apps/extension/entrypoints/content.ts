import { defineContentScript } from 'wxt/utils/define-content-script'
import { inspectPage, isExcluded } from '@router/merchants'
import type { Display, Reply } from '../lib/state'
import { deckPath } from '../ui/mark'

// Styles live inside a closed shadow tree, independent of the store's design system.
const suggestionStyles = `
  section {
    --ink:#f6f8f8; --muted:#b3bdbf; --accent:#c4fa88;
    --panel:#151819; --edge:#363d40; --chip:#28362d; --stroke:#55745d;
    box-sizing:border-box; width:min(342px, calc(100vw - 32px));
    display:grid; grid-template-columns:auto minmax(0, 1fr); align-items:center;
    gap:13px; padding:14px 34px 14px 15px; direction:ltr; overflow-wrap:anywhere;
    background:var(--panel); border:1px solid var(--edge); border-radius:15px;
    box-shadow:0 8px 30px #0a101622, 0 2px 6px #0a101614;
    color:var(--ink); font:14px/1.35 system-ui,sans-serif;
  }
  .light {
    --ink:#171b1e; --muted:#596368; --accent:#376516;
    --panel:#fff; --edge:#dce2e0; --chip:#d6fca4; --stroke:#b4df88;
  }
  strong {
    display:grid; place-items:center; box-sizing:border-box; width:56px; min-height:40px;
    font-size:13px; font-weight:750; letter-spacing:.3px; color:var(--accent);
    background:var(--chip); border:1px solid var(--stroke); border-radius:9px;
  }
  b { display:flex; align-items:center; gap:6px; font-weight:650; letter-spacing:-.25px }
  svg { width:16px; height:16px; flex:none; fill:var(--accent) }
  p { margin:3px 0 0; font-size:13px; font-weight:650; color:var(--accent) }
  small { display:block; margin-top:4px; color:var(--muted); font-size:12px }
  button {
    position:absolute; right:4px; top:4px; width:30px; height:30px; padding:0;
    cursor:pointer; background:none; border:0; border-radius:8px;
    color:var(--muted); font:19px/1 system-ui,sans-serif;
  }
  button:hover { background:var(--edge); color:var(--ink) }
  button:focus-visible { outline:2px solid var(--accent) }
`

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
      const keepFocus = document.activeElement === root
      remove()
      current = sig
      root = document.createElement('aside')
      root.setAttribute('data-card-router', '')
      root.style.cssText =
        'all:initial!important;position:fixed!important;bottom:16px!important;left:16px!important;z-index:2147483646!important'
      const shadow = root.attachShadow({ mode: 'closed' })
      const style = new CSSStyleSheet()
      style.replaceSync(suggestionStyles)
      shadow.adoptedStyleSheets = [style]
      const box = document.createElement('section')
      box.className = display.theme ?? 'dark'
      box.setAttribute('aria-label', 'Topdeck')
      const line = (tag: string, text: string, parent: HTMLElement = box) => {
        const el = document.createElement(tag)
        el.textContent = text
        parent.append(el)
        return el
      }
      line('strong', display.alias)
      const copy = document.createElement('div')
      box.append(copy)
      const heading = line('b', 'Topdeck recommends', copy)
      const ns = 'http://www.w3.org/2000/svg'
      const mark = document.createElementNS(ns, 'svg')
      mark.setAttribute('viewBox', '0 0 64 64')
      mark.setAttribute('aria-hidden', 'true')
      const path = document.createElementNS(ns, 'path')
      path.setAttribute('d', deckPath)
      mark.append(path)
      heading.prepend(mark)
      const rate = Number(display.netPct.toFixed(2)) + '%'
      const total =
        display.value == null
          ? null
          : (display.value / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
      line('p', total ? `${total} est. · ${rate} net` : `${rate} est. net`, copy)
      const note = display.warning || display.reason
      if (note) line('small', note, copy)
      const close = line('button', '×')
      close.setAttribute('aria-label', 'Dismiss suggestion')
      // A tap on the suggestion must never click a checkout control behind it.
      box.addEventListener('click', (event) => event.stopPropagation())
      close.addEventListener('click', () => {
        remove()
        void chrome.runtime.sendMessage({ type: 'dismiss' })
      })
      shadow.append(box)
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
      if (keepFocus) close.focus({ preventScroll: true })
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
