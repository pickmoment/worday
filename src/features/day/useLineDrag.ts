import { useEffect, useRef, useState, type PointerEvent } from 'react'

type Drag = {
  button: HTMLButtonElement
  id: string
  pointer: number
  origin: number
  y: number
  active: boolean
  frame?: number
}
type Drop = { id: string; target: string; after: boolean }
function destination(drag: Drag): Drop | undefined {
  const list = drag.button.closest('.paper-lines')
  if (!list) return
  const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-line]'))
  const from = rows.findIndex((node) => node.dataset.line === drag.id)
  if (from < 0) return
  // Hit-test actual row heights so long lines and touch scrolling work together.
  let to = from
  rows.forEach((node, index) => {
    const box = node.getBoundingClientRect()
    if (index < from && drag.y < box.top + box.height / 2) to = Math.min(index, to)
    if (index > from && drag.y > box.top + box.height / 2) to = Math.max(index, to)
  })
  return { id: drag.id, target: rows[to].dataset.line!, after: to > from }
}

export function useLineDrag(move: (id: string, target: string) => void) {
  const ref = useRef<Drag | undefined>(undefined)
  const [drop, show] = useState<Drop>()
  const suppress = useRef(false)

  function stop() {
    const drag = ref.current
    if (!drag) return
    ref.current = undefined
    if (drag.frame !== undefined) cancelAnimationFrame(drag.frame)
    if (drag.button.hasPointerCapture(drag.pointer)) drag.button.releasePointerCapture(drag.pointer)
    show(undefined)
  }
  useEffect(() => {
    function cancel(e: KeyboardEvent) {
      if (e.key === 'Escape') stop()
    }
    window.addEventListener('keydown', cancel)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', cancel)
      window.removeEventListener('blur', stop)
      stop()
    }
  }, [])
  function track(drag: Drag) {
    if (drag !== ref.current) return
    if (!drag.button.isConnected) {
      stop()
      return
    }
    const speed = drag.y < 45 ? -10 : drag.y > window.innerHeight - 45 ? 10 : 0
    if (speed) window.scrollBy(0, speed)
    const next = destination(drag)
    show((last) => (next?.target === last?.target ? last : next))
    drag.frame = speed ? requestAnimationFrame(() => track(drag)) : undefined
  }

  function handlers(id: string, tap: (button: HTMLButtonElement) => void) {
    return {
      onPointerDown(e: PointerEvent<HTMLButtonElement>) {
        if (!e.isPrimary || e.button !== 0) return
        stop()
        suppress.current = false
        e.currentTarget.setPointerCapture(e.pointerId)
        ref.current = {
          button: e.currentTarget,
          id,
          pointer: e.pointerId,
          origin: e.clientY,
          y: e.clientY,
          active: false,
        }
      },
      onPointerMove(e: PointerEvent<HTMLButtonElement>) {
        const drag = ref.current
        if (!drag || drag.pointer !== e.pointerId) return
        drag.y = e.clientY
        if (!drag.active && Math.abs(drag.origin - drag.y) < 4) return
        drag.active = true
        suppress.current = true
        if (drag.frame === undefined) track(drag)
      },
      onPointerUp(e: PointerEvent<HTMLButtonElement>) {
        const drag = ref.current
        if (!drag || e.pointerId !== drag.pointer) return
        drag.y = e.clientY
        const result = drag.active && destination(drag)
        stop()
        if (result && result.id !== result.target) move(result.id, result.target)
      },
      onPointerCancel: stop,
      onLostPointerCapture: stop,
      onClick(e: { detail: number; currentTarget: HTMLButtonElement }) {
        if (!suppress.current || e.detail === 0) tap(e.currentTarget)
        suppress.current = false
      },
    }
  }
  return { drop, handlers }
}
