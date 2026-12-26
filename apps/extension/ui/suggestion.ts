import type { Display, Reply, SuggestionDetails } from '../lib/state'
import { deckPath } from './mark'
import { suggestionStyles } from './suggestionStyles'

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '', cls = '') {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (cls) el.className = cls
  parent.append(el)
  return el
}

function drawArt(button: HTMLElement, display: Display) {
  const art = add(button, 'span', '', 'art')
  art.setAttribute('aria-hidden', 'true')
  if (display.pixels) {
    const canvas = add(art, 'canvas')
    canvas.width = 128
    canvas.height = 80
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const data = ctx.createImageData(canvas.width, canvas.height)
      const raw = atob(display.pixels)
      for (let i = 0; i < raw.length; i++) data.data[i] = raw.charCodeAt(i)
      ctx.putImageData(data, 0, 0)
      return
    }
    canvas.remove()
  }
  add(art, 'span', display.alias, 'fallback')
}

function showDetails(body: HTMLElement, detail: SuggestionDetails) {
  add(body, 'h3', 'How it adds up')
  for (const line of detail.calculation) add(body, 'p', line)
  if (detail.alternatives.length) {
    const comparison = add(body, 'div', '', 'compare')
    add(comparison, 'h3', 'Other cards')
    for (const { title, value } of detail.alternatives) {
      const row = add(comparison, 'div', '', 'alternative')
      add(row, 'span', title)
      add(row, 'b', value)
    }
  }
  if (detail.notes.length) {
    const notes = add(body, 'div', '', 'notes')
    for (const note of detail.notes) add(notes, 'p', note)
  }
}

// Prefer the bottom left, then the top left. Check again after expansion
// so the extra height doesn't put the comparison over a payment button.
function position(host: HTMLElement) {
  const { width, height } = host.getBoundingClientRect()
  const buttons = document.querySelectorAll('button,[role="button"],input[type=submit]')
  const blocked = (top: number) =>
    [...buttons].some((button) => {
      const r = button.getBoundingClientRect()
      return r.width && r.height && r.left < width + 16 && r.right > 16 &&
        r.top < top + height && r.bottom > top
    })
  const up = blocked(innerHeight - 16 - height) && !blocked(16)
  host.style.setProperty('bottom', up ? 'auto' : '16px', 'important')
  host.style.setProperty('top', up ? '16px' : 'auto', 'important')
}

export function mountSuggestion(display: Display, dismiss: () => void, keepFocus: boolean) {
  const host = document.createElement('aside')
  host.setAttribute('data-card-router', '')
  host.style.cssText =
    'all:initial!important;position:fixed!important;bottom:16px!important;left:16px!important;z-index:2147483646!important'
  const shadow = host.attachShadow({ mode: 'closed' })
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(suggestionStyles)
  shadow.adoptedStyleSheets = [sheet]
  const box = document.createElement('section')
  box.className = display.theme
  box.setAttribute('aria-label', 'Topdeck')
  const header = add(box, 'header')
  const toggle = add(header, 'button', '', 'toggle')
  toggle.type = 'button'
  toggle.setAttribute('aria-expanded', 'false')
  toggle.setAttribute('aria-controls', 'details')
  toggle.title = 'Topdeck · Show or hide reward details'
  drawArt(toggle, display)
  const copy = add(toggle, 'span')
  add(copy, 'strong', display.title)
  const value = add(copy, 'span', '', 'value')
  const ns = 'http://www.w3.org/2000/svg'
  const mark = document.createElementNS(ns, 'svg')
  mark.setAttribute('viewBox', '0 0 64 64')
  mark.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', deckPath)
  mark.append(path)
  const reward = add(value, 'span', display.reward, 'reward')
  reward.prepend(mark)
  if (display.secondary) add(value, 'span', display.secondary, 'secondary')
  add(value, 'span', '', 'chevron').setAttribute('aria-hidden', 'true')
  if (display.warning) add(copy, 'span', display.warning, 'warning')
  const close = add(header, 'button', '×', 'close')
  close.type = 'button'
  close.setAttribute('aria-label', 'Dismiss suggestion')
  const body = add(box, 'div')
  body.id = 'details'
  // Make the breakdown a focus target so selecting text or scrolling inside
  // it doesn't move focus to the store and collapse the panel.
  body.tabIndex = -1
  body.hidden = true
  body.setAttribute('aria-live', 'polite')
  let revision = 0
  function collapse() {
    revision++
    toggle.setAttribute('aria-expanded', 'false')
    body.hidden = true
    body.replaceChildren()
    position(host)
  }
  async function expand() {
    const request = ++revision
    toggle.setAttribute('aria-expanded', 'true')
    body.hidden = false
    body.textContent = 'Calculating…'
    try {
      const reply: Reply = await chrome.runtime.sendMessage({
        type: 'details',
        title: display.title,
        reward: display.reward,
      })
      if (revision !== request || !host.isConnected) return
      if (!reply.details) throw new Error('Checkout changed')
      body.replaceChildren()
      showDetails(body, reply.details)
    } catch {
      if (revision !== request || !host.isConnected) return
      body.textContent = 'Check the extension for the latest estimate.'
    }
    position(host)
  }
  // Never forward a click to a checkout control or open account comparisons
  // in response to a script-generated event.
  box.addEventListener('click', (event) => event.stopPropagation())
  toggle.addEventListener('click', (event) => {
    if (!event.isTrusted) return
    if (body.hidden) void expand()
    else collapse()
  })
  close.addEventListener('click', dismiss)
  box.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (body.hidden) dismiss()
      else {
        collapse()
        toggle.focus({ preventScroll: true })
      }
    }
  })
  host.addEventListener('focusout', () => {
    if (!body.hidden) collapse()
  })
  shadow.append(box)
  document.documentElement.append(host)
  position(host)
  if (keepFocus) toggle.focus({ preventScroll: true })
  return {
    host,
    refresh() {
      if (!body.hidden) void expand()
    },
  }
}
