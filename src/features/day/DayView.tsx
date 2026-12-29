import { lazy, Suspense, useCallback, useMemo, useEffect, useRef, useState, type ReactNode } from 'react'
import { CornerDownLeft, Eraser, History } from 'lucide-react'
import { DayMargin, TaskDestination } from './DayPlans'
import { Review } from './Review'
import { DraftBullet } from './DraftBullet'
import { EraseRows } from './EraseRows'
import { adjacentItem, type EditPoint } from './caret'
import { useWritingSound } from '../../ui/useWritingSound'
import { LogRows } from './LogRows'
import {
  appendLog,
  changeDraft,
  draftText,
  logProblem,
  parseLog,
  displayWord,
  type LogLine,
} from '../../domain/bullets'
import { fiveYears, monthKey } from '../../domain/dates'
import { recordPractice, removeWord, unlinkPractice } from '../../domain/diary'
import type { Change, ViewProps, Word } from '../../domain/types'
import { DailyGoal } from '../goals/DailyGoal'
import './day.css'

const Oracle = lazy(() => import('../oracle/Oracle'))

interface Props extends ViewProps {
  panelOpen: boolean
  heading: ReactNode
  historyButtons: ReactNode
  draft: string
  setDraft: (date: string, text: string) => void
  update: (change: Change, draft?: { date: string; text: string }) => void
  saving: boolean
}

export default function DayView({
  date,
  today,
  heading,
  historyButtons,
  panelOpen,
  navigate,
  data,
  update,
  draft,
  setDraft,
  saving,
  editGoal,
}: Props) {
  const [bullet, setBullet] = useState<Word['bullet']>(date > today ? 'task' : undefined)
  const [destination, send] = useState<{ id: string; mode: 'carry' | 'schedule' }>()
  const [erasing, setErasing] = useState(false)
  const [oracle, ask] = useState<{ source?: Word }>()
  const field = useRef<HTMLTextAreaElement>(null)
  const memory = useMemo(
    () =>
      fiveYears(date)
        .slice(0, -1)
        .reverse()
        .find((d) => data.entries[d]?.words.length),
    [date, data.entries],
  )
  const [problem, setProblem] = useState('')
  const [editing, edit] = useState<EditPoint>()
  const playStroke = useWritingSound()
  const month = monthKey(date)
  const goal = data.goals[month]
  const entry = data.entries[date]
  const selected = destination && entry?.words.find((w) => w.id === destination.id && w.bullet === 'task')
  const practice = entry?.goalLink && entry.words.find((w) => w.id === entry.goalLink?.wordId)

  useEffect(() => {
    if (panelOpen) setErasing(false)
  }, [panelOpen])
  useEffect(() => {
    if (!erasing) return
    const cancel = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setErasing(false)
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [erasing])

  const focusDraft = useCallback(() => {
    field.current?.focus()
    field.current?.setSelectionRange(0, 0)
  }, [])
  const askAbout = useCallback((source: Word) => ask({ source }), [])
  const sendTask = useCallback((id: string, mode: 'carry' | 'schedule') => send({ id, mode }), [])
  const remove = useCallback(
    (w: Word) => {
      setProblem('')
      update((d) => removeWord(d, date, w.id))
    },
    [update, date],
  )
  function add(lines: LogLine[], source: 'input' | 'practice') {
    const message = logProblem(data, date, lines)
    if (message && !(source === 'practice' && entry?.words.some((w) => w.text === goal.action))) {
      setProblem(message)
      return
    }
    setProblem('')
    update(
      (d) => (source === 'practice' ? recordPractice(d, date) : appendLog(d, date, lines)),
      source === 'input' ? { date, text: '' } : undefined,
    )
    if (source === 'input') {
      const last = lines.at(-1)?.bullet
      setBullet(last === 'done' ? 'task' : last)
      setErasing(false)
      field.current?.focus()
    }
  }
  function submit() {
    const lines = parseLog(draft, bullet)
    if (lines.length) add(lines, 'input')
  }
  return (
    <section className="day">
      <Review {...{ date, today, data, update, navigate }} notify={setProblem} />
      <article className="journal right-page" aria-label={today === date ? '오늘의 일기' : date + ' 일기'}>
        <div className="journal-heading">
          {heading}
          <div className="journal-tools">
            {historyButtons}
            <button
              type="button"
              className="eraser-toggle"
              aria-label="지우개"
              aria-pressed={erasing}
              onClick={() => {
                edit(undefined)
                setErasing(!erasing)
              }}
            >
              <Eraser size={20} strokeWidth={1.65} />
            </button>
          </div>
        </div>
        <div
          aria-busy={saving}
          onInput={(event) => {
            const { inputType, data: inserted } = event.nativeEvent as InputEvent
            if (
              inserted?.trim() &&
              ['insertText', 'insertCompositionText', 'insertFromComposition'].includes(inputType)
            )
              playStroke(data.settings.writingSound ?? 'pencil')
          }}
          className={'paper-lines' + (erasing ? ' erasing' : '')}
        >
          {!erasing && <label htmlFor="diary-draft" aria-label="일기 쓰기" />}
          {erasing ? (
            <EraseRows entry={entry} erase={remove} />
          ) : (
            <LogRows
              entry={entry}
              ask={askAbout}
              update={update}
              hasGoal={!!goal && date <= today}
              send={sendTask}
              editing={editing}
              edit={edit}
              erase={remove}
              focusDraft={focusDraft}
            />
          )}
          <div className="direct" inert={erasing}>
            <DraftBullet
              value={bullet}
              ask={() => ask({})}
              choose={(type) => {
                setBullet(type)
                field.current?.focus()
              }}
            />
            <textarea
              ref={field}
              id="diary-draft"
              aria-label="직접 적기"
              rows={1}
              value={draftText(draft)}
              onChange={(e) => {
                const inputType = (e.nativeEvent as InputEvent).inputType
                setDraft(
                  date,
                  changeDraft(
                    draft,
                    e.target.value,
                    e.target.selectionStart,
                    inputType === 'insertLineBreak' || inputType === 'insertParagraph',
                  ),
                )
                setProblem('')
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return
                const last = entry?.words.at(-1)
                if (last && adjacentItem(e) === -1) {
                  e.preventDefault()
                  edit({ id: last.id, edge: 'end' })
                } else if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  submit()
                }
              }}
            />
            <button aria-label="기록 추가" disabled={!draft.trim()} onClick={submit}>
              <CornerDownLeft size={18} />
            </button>
          </div>
        </div>

        <div className="annotation" role="status">
          {problem}
        </div>
        <DayMargin {...{ data, date, today, update }} notify={setProblem} />
        {destination && selected && (
          <TaskDestination
            {...{ data, date, today, update }}
            word={selected}
            mode={destination.mode}
            close={() => send(undefined)}
          />
        )}
        {goal && date <= today && (
          <DailyGoal
            goal={goal}
            practice={practice}
            edit={() => editGoal(month)}
            toggle={() => {
              if (practice) update((d) => unlinkPractice(d, date))
              else add([{ text: goal.action }], 'practice')
            }}
          />
        )}
        {memory && (
          <button className="memory" onClick={() => navigate(date, 'years')}>
            <History size={15} />
            <time>{memory.slice(0, 4)}년 이날</time>
            <span>{data.entries[memory].words.map(displayWord).join(' · ')}</span>
          </button>
        )}
      </article>
      {oracle && (
        <Suspense fallback={null}>
          <Oracle
            date={date}
            data={data}
            update={update}
            source={oracle.source}
            draft={draftText(draft)}
            close={() => ask(undefined)}
          />
        </Suspense>
      )}
    </section>
  )
}
