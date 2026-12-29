import { memo, useEffect, useRef, useState } from 'react'
import {
  Bookmark,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Check,
  Undo2,
  CalendarDays,
} from 'lucide-react'
import { InkStar } from '../../ui/PriorityMark'
import { LineMarks, ScheduledDate } from './LineMarks'
import {
  bulletGlyph,
  toggleInspiration,
  toggleTask,
  moveLine,
  setBullet,
  toggleImportant,
} from '../../domain/bullets'
import type { Entry, Word, ViewProps } from '../../domain/types'
import type { EditPoint } from './caret'
import { LineEditor } from './LineEditor'
import { setRepresentative, linkPractice, unlinkPractice } from '../../domain/diary'
import { useLineDrag } from './useLineDrag'
import './lines.css'

interface Props {
  entry?: Entry
  update: ViewProps['update']
  open?: () => void
  ask?: (source: Word) => void
  hasGoal?: boolean
  editing?: EditPoint
  edit?: (point?: EditPoint) => void
  erase?: (word: Word) => void
  focusDraft?: () => void
  send?: (id: string, mode: 'carry' | 'schedule') => void
  carry?: (word: Word) => void
}
const types = [
  [undefined, '–', '메모'],
  ['task', '•', '할 일'],
  ['event', '○', '사건'],
  ['done', '×', '완료'],
  ['cancelled', '⊘', '취소'],
] as const

export const LogRows = memo(function LogRows({
  entry,
  update,
  open,
  ask,
  carry,
  send,
  hasGoal,
  editing,
  edit,
  erase,
  focusDraft,
}: Props) {
  const [menu, setMenu] = useState<{ id: string; mode: 'type' | 'move'; above: boolean }>()
  const origin = useRef<HTMLButtonElement | null>(null)
  const popup = useRef<HTMLDivElement | null>(null)
  const move = (id: string, target: string) => {
    if (entry) update((d) => moveLine(d, entry.date, id, target))
  }
  const { drop, handlers } = useLineDrag(move)
  function close(restore = popup.current?.contains(document.activeElement)) {
    setMenu(undefined)
    if (restore) origin.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!menu) return
    function outside(e: Event) {
      if (!popup.current?.contains(e.target as Node) && !origin.current?.contains(e.target as Node))
        setMenu(undefined)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') close(true)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    if (origin.current === document.activeElement)
      popup.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])

  function select(id: string, mode: 'type' | 'move', button: HTMLButtonElement) {
    if (menu?.id === id && menu.mode === mode) {
      close()
      return
    }
    origin.current = button
    const box = button.getBoundingClientRect()
    setMenu({ id, mode, above: box.bottom > window.innerHeight - 220 && box.top > 220 })
  }

  if (!entry) return null
  const { words, date } = entry
  return words.map((w, index) => {
    const linked = entry.goalLink?.wordId === w.id
    const action = w.bullet === 'task' ? '완료' : '완료 취소'
    const task = w.bullet === 'task' || w.bullet === 'done'
    const toggle = () => update((d) => toggleTask(d, date, w.id))
    const mark = bulletGlyph(w)
    const togglePriority = () => update((d) => toggleImportant(d, date, w.id))
    const classes = 'log-item ' + (w.bullet ?? 'note')
    const active = menu?.id === w.id ? menu : undefined
    const position =
      drop?.id === w.id
        ? ' lifted'
        : drop?.target === w.id
          ? drop.after
            ? ' drop-after'
            : ' drop-before'
          : ''
    const shift = (dir: number) => {
      const target = words[index + dir]
      if (target) move(w.id, target.id)
    }
    return (
      <div className={classes + position} data-line={w.id} key={w.id}>
        <LineMarks word={w} toggle={togglePriority} />
        {carry ? (
          task ? (
            <button
              className="bullet"
              title={action}
              aria-label={date + ' ' + w.text + ' ' + action}
              onClick={toggle}
            >
              {mark}
            </button>
          ) : (
            <span className="bullet">{mark}</span>
          )
        ) : (
          <button
            className="bullet"
            aria-label={w.text + ' 기호 바꾸기'}
            aria-expanded={active?.mode === 'type'}
            onClick={(e) => select(w.id, 'type', e.currentTarget)}
          >
            {mark}
          </button>
        )}
        {edit && erase && editing?.id === w.id ? (
          <LineEditor
            word={w}
            entry={entry}
            edge={editing.edge}
            close={() => edit()}
            update={update}
            erase={(keepWriting) => {
              erase(w)
              const previous = words[index - 1]
              if (keepWriting && previous) edit({ id: previous.id, edge: 'end' })
              else {
                edit()
                if (keepWriting) focusDraft?.()
              }
            }}
            move={(direction) => {
              const target = words[index + direction]
              if (target) edit({ id: target.id, edge: direction === -1 ? 'end' : 'start' })
              else if (direction === 1) {
                edit()
                focusDraft?.()
              }
            }}
          />
        ) : (
          <button
            className="log-text"
            aria-label={w.text + (carry ? ' 지난 기록 열기' : w.reading ? ' 점괘 보기' : ' 편집')}
            onClick={() => (open ? open() : w.reading ? ask?.(w) : edit?.({ id: w.id, edge: 'end' }))}
          >
            {entry.goalLink?.wordId === w.id && <Bookmark size={14} fill="currentColor" aria-label="실천" />}
            {w.text}
            <ScheduledDate word={w} />
          </button>
        )}
        {carry && w.bullet === 'task' && (
          <button className="carry" onClick={() => carry(w)} aria-label={w.text + ' 이월'}>
            이월
            <ArrowRight size={15} />
          </button>
        )}
        {!carry && editing?.id !== w.id && (
          <div className="line-tools">
            {task && (
              <button title={action} aria-label={w.text + ' ' + action} onClick={toggle}>
                {w.bullet === 'task' ? <Check size={17} /> : <Undo2 size={16} />}
              </button>
            )}
            {words.length > 1 && (
              <button
                className="drag-handle"
                aria-label={w.text + ' 순서 바꾸기'}
                aria-expanded={active?.mode === 'move'}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault()
                    shift(e.key === 'ArrowUp' ? -1 : 1)
                  }
                }}
                {...handlers(w.id, (button) => select(w.id, 'move', button))}
              >
                <GripVertical size={17} />
              </button>
            )}
          </div>
        )}
        {active && (
          <div
            role="group"
            ref={popup}
            className={'line-menu ' + active.mode + (active.above ? ' above' : '')}
            aria-label={active.mode === 'type' ? '줄 기호' : '줄 이동'}
          >
            {active.mode === 'type' ? (
              <>
                {w.reading ? (
                  <button
                    onClick={() => {
                      close()
                      edit?.({ id: w.id, edge: 'end' })
                    }}
                  >
                    제목 수정
                  </button>
                ) : (
                  types.map(([type, glyph, label]) => (
                    <button
                      key={label}
                      aria-pressed={w.bullet === type}
                      onClick={() => {
                        update((d) => setBullet(d, date, w.id, type))
                        close()
                      }}
                    >
                      <b aria-hidden>{glyph}</b>
                      {label}
                    </button>
                  ))
                )}
                <button
                  aria-pressed={!!w.important}
                  onClick={() => {
                    togglePriority()
                    close()
                  }}
                >
                  <InkStar />
                  중요
                </button>
                <button
                  aria-pressed={w.bullet === 'idea' || !!w.inspired}
                  onClick={() => {
                    update((d) => toggleInspiration(d, date, w.id))
                    close()
                  }}
                >
                  <b aria-hidden>!</b>영감
                </button>
                <button
                  aria-pressed={entry.pinnedId === w.id}
                  title="달력에 올리기"
                  aria-label="달력에 올리기"
                  onClick={() => {
                    update((d) => setRepresentative(d, date, w.id))
                    close()
                  }}
                >
                  <CalendarDays size={14} />
                  대표
                </button>
                {send && w.bullet === 'task' && (
                  <>
                    <button
                      className="line-send"
                      onClick={() => {
                        close()
                        send(w.id, 'carry')
                      }}
                    >
                      <b aria-hidden>›</b>이월
                    </button>
                    <button
                      className="line-send"
                      onClick={() => {
                        close()
                        send(w.id, 'schedule')
                      }}
                    >
                      <b aria-hidden>‹</b>예약
                    </button>
                  </>
                )}
                {ask && (
                  <button
                    className="line-oracle"
                    onClick={() => {
                      close()
                      ask(w)
                    }}
                  >
                    <b aria-hidden>☯</b>
                    {w.reading ? '점괘 보기' : '주역에 묻기'}
                  </button>
                )}
                {hasGoal && (
                  <button
                    className="line-goal"
                    aria-pressed={linked}
                    onClick={() => {
                      update((d) => (linked ? unlinkPractice(d, date) : linkPractice(d, date, w.id)))
                      close()
                    }}
                  >
                    <Bookmark size={14} />
                    {linked ? '실천 연결 해제' : '목표에 연결하기'}
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  disabled={index === 0}
                  onClick={() => {
                    shift(-1)
                    close()
                  }}
                >
                  <ArrowUp size={15} />
                  위로
                </button>
                <button
                  disabled={index === words.length - 1}
                  onClick={() => {
                    shift(1)
                    close()
                  }}
                >
                  <ArrowDown size={15} />
                  아래로
                </button>
              </>
            )}
          </div>
        )}
      </div>
    )
  })
})
