import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Word } from '../../domain/types'

const options = [
  [undefined, '–', '메모'],
  ['task', '•', '할 일'],
  ['event', '○', '사건'],
  ['idea', '!', '영감'],
] as const

export function DraftBullet({
  value,
  choose,
  ask,
}: {
  value: Word['bullet']
  ask: () => void
  choose: (value: Word['bullet']) => void
}) {
  const [show, open] = useState(false)
  const [above, flip] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!show) return
    const dismiss = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) open(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        open(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', escape)
    if (trigger.current === document.activeElement)
      root.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [show])
  const [, mark, label] = options.find(([type]) => type === value) ?? options[0]
  return (
    <div ref={root} className="draft-bullet">
      <button
        type="button"
        className="bullet"
        ref={trigger}
        aria-label="새 줄 기호 변경"
        title={label}
        aria-expanded={show}
        onClick={(e) => {
          flip(e.currentTarget.getBoundingClientRect().bottom > window.innerHeight - 110)
          open(!show)
        }}
      >
        {mark}
        <ChevronDown size={10} aria-hidden />
      </button>
      {show && (
        <div
          className={'line-menu draft-menu' + (above ? ' above' : '')}
          role="group"
          aria-label="새 줄 종류"
        >
          {options.map(([type, glyph, name]) => (
            <button
              key={name}
              aria-pressed={type === value}
              onClick={() => {
                open(false)
                choose(type)
              }}
            >
              <b aria-hidden>{glyph}</b>
              {name}
            </button>
          ))}
          <button
            className="line-oracle"
            onClick={() => {
              open(false)
              ask()
            }}
          >
            <b aria-hidden>☯</b>주역에 묻기
          </button>
        </div>
      )}
    </div>
  )
}
