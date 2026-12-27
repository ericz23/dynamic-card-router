import type { PointerEvent as ReactPointerEvent } from 'react'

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
  const offset = start - row.getBoundingClientRect().top
  const controller = new AbortController()
  const { signal } = controller
  let frame = 0
  let lifted = false
  let target = index
  let y = start

  function paint() {
    // Only the summary moves visually, leaving the row bounds stable for hit testing.
    const bounds = rows.map((r) => r.getBoundingClientRect())
    const over = bounds.findIndex((r) => y < r.bottom)
    const next = over < 0 ? rows.length - 1 : over
    row.style.setProperty('--drag-offset', y - bounds[index].top - offset + 'px')
    if (target === next) return
    rows[target].classList.remove('put-before', 'put-after')
    target = next
    if (target !== index) rows[target].classList.add(target < index ? 'put-before' : 'put-after')
  }

  function scroll() {
    const top = list.querySelector('.column-headings')!.getBoundingClientRect().bottom ||
      document.querySelector('.wallet-header')!.getBoundingClientRect().bottom
    const bottom = document.querySelector('.settings-actions')?.getBoundingClientRect().top ?? innerHeight
    const speed = y < top + 24 ? -10 : y > bottom - 32 ? 10 : 0
    if (speed) window.scrollBy(0, speed)
    frame = requestAnimationFrame(scroll)
  }

  function cancel() {
    controller.abort()
    cancelAnimationFrame(frame)
    rows[target].classList.remove('put-before', 'put-after')
    row.classList.remove('in-flight')
    row.style.removeProperty('--drag-offset')
    list.classList.remove('arranging')
    if (grip.hasPointerCapture(pointerId)) grip.releasePointerCapture(pointerId)
  }

  function moving(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    y = e.clientY
    if (!lifted) {
      if (Math.abs(y - start) < 5) return
      lifted = true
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
    if (lifted && inside) moving(e)
    cancel()
    if (lifted && inside && target !== index) onDrop(target)
  }

  grip.setPointerCapture(pointerId)
  grip.addEventListener('pointermove', moving, { signal })
  grip.addEventListener('pointerup', end, { signal })
  grip.addEventListener('lostpointercapture', cancel, { signal })
  grip.addEventListener('pointercancel', cancel, { signal })
  window.addEventListener('blur', cancel, { signal })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cancel()
  }, { signal })
  return cancel
}
