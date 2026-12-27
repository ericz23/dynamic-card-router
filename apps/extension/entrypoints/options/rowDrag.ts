import type { PointerEvent as ReactPointerEvent } from 'react'
import { flushSync } from 'react-dom'

const settle = { id: 'wallet-drop', duration: 210, easing: 'cubic-bezier(.2,.75,.25,1)' }

function translate(y: number) {
  return `translateY(${y}px)`
}

function midpoint(rect: DOMRect) {
  return rect.top + rect.height / 2
}

// Keep the wallet unchanged while dragging. Only a completed drop can trigger a save.
export function startRowDrag(
  event: ReactPointerEvent<HTMLButtonElement>,
  onLift: () => void,
  onDrop: (target: number) => void,
) {
  const grip = event.currentTarget
  const row = grip.closest<HTMLElement>('.arrange')!
  const list = row.parentElement!
  const rows = Array.from(list.querySelectorAll<HTMLElement>(':scope > .arrange'))
  const index = rows.indexOf(row)
  const { pointerId, clientY: start } = event
  const grab = start - row.getBoundingClientRect().top
  const controller = new AbortController()
  const { signal } = controller
  let frame = 0
  let slots: DOMRect[] | undefined
  let initialScroll = 0
  let target = index
  let y = start

  function paint() {
    if (!slots) return
    // Test against the original layout. A sliding neighbor must never move its own
    // threshold or the gap will oscillate under a stationary pointer.
    const { top, height } = slots[index]
    const dragTop = y - grab + window.scrollY - initialScroll
    row.style.transform = translate(dragTop - top)
    let next = index
    if (dragTop < top) {
      while (next > 0 && dragTop < midpoint(slots[next - 1])) next--
    } else {
      while (next < rows.length - 1 && dragTop + height > midpoint(slots[next + 1])) next++
    }
    if (target === next) return
    target = next
    rows.forEach((other, i) => {
      if (i === index) return
      if (target <= i && i < index) other.style.transform = translate(height)
      else if (index < i && i <= target) other.style.transform = translate(-height)
      else other.style.removeProperty('transform')
    })
  }

  function scroll() {
    const top = list.querySelector('.column-headings')!.getBoundingClientRect().bottom ||
      document.querySelector('.wallet-header')!.getBoundingClientRect().bottom
    const bottom = document.querySelector('.settings-actions')?.getBoundingClientRect().top ?? innerHeight
    const speed = y < top + 24 ? -10 : y > bottom - 32 ? 10 : 0
    if (speed) window.scrollBy(0, speed)
    frame = requestAnimationFrame(scroll)
  }

  function finish(drop: boolean) {
    if (signal.aborted) return
    controller.abort()
    cancelAnimationFrame(frame)
    if (grip.hasPointerCapture(pointerId)) grip.releasePointerCapture(pointerId)
    if (!slots) return

    // Start the final animation from the actual frame on screen, even if the
    // pointer was released halfway through another card's transition.
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches
    const before = animate ? rows.map((r) => r.getBoundingClientRect().top) : []
    list.classList.remove('arranging')
    row.classList.remove('in-flight')
    rows.forEach((r) => r.style.removeProperty('transform'))
    if (drop && target !== index) flushSync(() => onDrop(target))
    if (!animate) return
    const deltas = rows.map((r, i) => before[i] - r.getBoundingClientRect().top)
    rows.forEach((r, i) => {
      if (Math.abs(deltas[i]) < 0.5) return
      const lift = r === row ? { zIndex: 4, backgroundColor: 'var(--surface)' } : {}
      r.animate([{ ...lift, transform: translate(deltas[i]) }, { ...lift, transform: 'none' }], settle)
    })
  }

  function cancel() {
    finish(false)
  }

  function moving(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    y = e.clientY
    if (!slots) {
      if (Math.abs(y - start) < 5) return
      for (const r of rows) {
        for (const animation of r.getAnimations()) {
          if (animation.id === settle.id) animation.cancel()
        }
      }
      initialScroll = window.scrollY
      slots = rows.map((r) => r.getBoundingClientRect())
      onLift()
      list.classList.add('arranging')
      row.classList.add('in-flight')
      window.addEventListener('scroll', paint, { signal })
      frame = requestAnimationFrame(scroll)
    }
    paint()
  }

  function end(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    const inside = e.clientX >= 0 && e.clientX <= innerWidth && e.clientY >= 0 && e.clientY <= innerHeight
    if (slots && inside) moving(e)
    finish(inside)
  }

  grip.setPointerCapture(pointerId)
  grip.addEventListener('pointermove', moving, { signal })
  grip.addEventListener('pointerup', end, { signal })
  grip.addEventListener('lostpointercapture', cancel, { signal })
  grip.addEventListener('pointercancel', cancel, { signal })
  window.addEventListener('blur', cancel, { signal })
  window.addEventListener('resize', cancel, { signal })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cancel()
  }, { signal })
  return cancel
}
