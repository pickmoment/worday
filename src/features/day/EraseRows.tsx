import { useEffect, useRef, useState } from 'react'
import { Bookmark, Check, Undo2, GripVertical } from 'lucide-react'
import { LineMarks, ScheduledDate } from './LineMarks'
import { bulletGlyph } from '../../domain/bullets'
import type { Entry, Word } from '../../domain/types'

interface FadingLine {
  word: Word
  index: number
  height: number
  width: number
  linked: boolean
}

export function EraseRows({ entry, erase }: { entry?: Entry; erase: (word: Word) => void }) {
  const [fading, setFading] = useState<FadingLine[]>([])
  const timers = useRef(new Set<number>())
  useEffect(() => {
    const active = timers.current
    return () => active.forEach((id) => window.clearTimeout(id))
  }, [])
  const words = entry?.words ?? []
  const lines = words.map((w) => (
    <button
      className={'log-item erase-row ' + (w.bullet ?? 'note')}
      key={w.id}
      aria-label={w.text + ' 지우기'}
      onClick={(e) => {
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          // Keep only the ink on screen briefly. Persist the deletion immediately.
          const ghost = {
            word: w,
            index: Array.from(e.currentTarget.parentElement!.children).indexOf(e.currentTarget),
            height: e.currentTarget.offsetHeight,
            width: e.currentTarget.querySelector('.log-text')!.getBoundingClientRect().width,
            linked: entry?.goalLink?.wordId === w.id,
          }
          setFading((old) => [...old.filter((item) => item.word.id !== w.id), ghost])
          const timer = window.setTimeout(() => {
            timers.current.delete(timer)
            setFading((old) => old.filter((item) => item !== ghost))
          }, 300)
          timers.current.add(timer)
        }
        erase(w)
      }}
    >
      <LineMarks word={w} />
      <span className="bullet">{bulletGlyph(w)}</span>
      <span className="log-text">
        {entry?.goalLink?.wordId === w.id && <Bookmark size={14} fill="currentColor" aria-hidden />}
        {w.text}
        <ScheduledDate word={w} />
      </span>
      <span className="line-tools" aria-hidden>
        {w.bullet === 'task' && (
          <span>
            <Check size={17} />
          </span>
        )}
        {w.bullet === 'done' && (
          <span>
            <Undo2 size={16} />
          </span>
        )}
        {words.length > 1 && (
          <span className="drag-handle">
            <GripVertical size={17} />
          </span>
        )}
      </span>
    </button>
  ))
  for (const { word, index, height, width, linked } of fading) {
    if (words.some((w) => w.id === word.id)) continue
    lines.splice(
      index,
      0,
      <div key={'erase-' + word.id} className="erased-ink" aria-hidden style={{ height }}>
        <div className={'log-item ' + (word.bullet ?? 'note')}>
          <LineMarks word={word} />
          <span className="bullet">{bulletGlyph(word)}</span>
          <span className="erased-text" style={{ width }}>
            {linked && <Bookmark size={14} fill="currentColor" />}
            {word.text}
            <ScheduledDate word={word} />
          </span>
        </div>
      </div>,
    )
  }
  return <>{lines}</>
}
