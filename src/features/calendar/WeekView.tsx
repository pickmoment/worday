import { DeferredDetails } from '../../ui/DeferredDetails'
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, Bookmark, Check, ChevronDown, ChevronRight, Pencil, Plus, X } from 'lucide-react'
import { addDays, monthKey, weekDates } from '../../domain/dates'
import { displayWord, migrateTask, setBullet, toggleTask } from '../../domain/bullets'
import { setReflection } from '../../domain/planner'
import { normalizeWord, setWeeklyPlan } from '../../domain/diary'
import { TEXT_LIMIT } from '../../domain/limits'
import type { Goal, ViewProps, Word } from '../../domain/types'
import { RecordLines } from './RecordLines'
import './calendar.css'
import './week.css'

type WeekProps = Pick<ViewProps, 'data' | 'update'>

function shortDate(date: string) {
  return Number(date.slice(5, 7)) + '.' + Number(date.slice(8))
}

function WeekTasks({
  dates,
  date,
  navigate,
  data,
  update,
}: WeekProps & Pick<ViewProps, 'date' | 'navigate'> & { dates: string[] }) {
  const [message, setMessage] = useState('')
  const { pending, done } = useMemo(() => {
    const pending: { day: string; word: Word }[] = []
    const done: typeof pending = []
    for (const day of dates) {
      for (const word of data.entries[day]?.words ?? []) {
        if (word.bullet === 'task') pending.push({ day, word })
        else if (word.bullet === 'done') done.push({ day, word })
      }
    }
    return { pending, done }
  }, [dates, data.entries])

  function migrate(day: string, word: Word) {
    const target = addDays(day, 7)
    const result = migrateTask(data, day, target, word.id)
    if (result === data) {
      const duplicate = data.entries[target]?.words.some((item) => item.text === word.text)
      setMessage(duplicate ? shortDate(target) + '에 같은 기록이 있어요.' : '다음 주로 옮기지 못했어요.')
      return
    }
    update((current) => (current === data ? result : migrateTask(current, day, target, word.id)))
    setMessage('')
  }

  function taskRow({ day, word }: { day: string; word: Word }) {
    const complete = word.bullet === 'done'
    return (
      <div key={day + word.id} className="week-task">
        <time dateTime={day}>{shortDate(day)}</time>
        <button
          className="week-check"
          aria-label={word.text + (complete ? ' 완료 취소' : ' 완료')}
          aria-pressed={complete}
          onClick={() => {
            setMessage('')
            update((current) => toggleTask(current, day, word.id))
          }}
        >
          <span aria-hidden>{complete && <Check size={14} />}</span>
          {word.important && '★ '}
          {word.inspired && '! '}
          {word.text}
        </button>
        {!complete && (
          <>
            <button
              aria-label={word.text + ' 취소'}
              title="할 일 취소"
              onClick={() => {
                setMessage('')
                update((current) => setBullet(current, day, word.id, 'cancelled'))
              }}
            >
              <X size={16} aria-hidden />
            </button>
            <button
              aria-label={word.text + ' 다음 주로 이월'}
              disabled={day > '9998-12-24'}
              title="다음 주 같은 요일로 이월"
              onClick={() => migrate(day, word)}
            >
              <ArrowRight size={17} aria-hidden />
            </button>
          </>
        )}
      </div>
    )
  }

  return (
    <section className="week-tasks">
      <header>
        <h2>이번 주 할 일</h2>
        <button onClick={() => navigate(date, 'day')} title="일간에서 할 일 적기">
          <Plus size={15} aria-hidden /> {shortDate(date)} 기록
        </button>
      </header>
      {pending.map(taskRow)}
      {!pending.length && <div className="week-empty" aria-hidden />}
      {message && <p role="status">{message}</p>}
      {done.length > 0 && (
        <DeferredDetails
          summary={
            <>
              완료한 일 {done.length}개 <ChevronDown size={16} aria-hidden />
            </>
          }
        >
          {() => done.map(taskRow)}
        </DeferredDetails>
      )}
    </section>
  )
}

function Reflection({ start, data, update }: WeekProps & { start: string }) {
  const saved = data.books[monthKey(start)]?.reflections[start] ?? ''
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const changed = draft !== null && draft !== saved
  function reset() {
    setDraft(null)
    setError(false)
  }
  return (
    <form
      className="week-reflection"
      onSubmit={(event) => {
        event.preventDefault()
        if (!changed) return
        const text = normalizeWord(draft)
        if (text !== saved) {
          if (setReflection(data, start, text) === data) {
            setError(true)
            return
          }
          update((current) => setReflection(current, start, text))
        }
        reset()
      }}
    >
      <header>
        <h2>주간 회고</h2>
        {changed && (
          <div onMouseDown={(event) => event.preventDefault()}>
            <button type="button" aria-label="회고 취소" onClick={reset}>
              취소
            </button>
            <button type="submit" aria-label="회고 저장">
              저장
            </button>
          </div>
        )}
      </header>
      <textarea
        data-unchanged={!changed}
        aria-label="주간 회고"
        value={draft ?? saved}
        maxLength={TEXT_LIMIT}
        rows={5}
        onBlur={(event) => {
          const form = event.currentTarget.form
          if (changed && form && !form.contains(event.relatedTarget)) form.requestSubmit()
        }}
        onChange={(event) => {
          setDraft(event.target.value)
          setError(false)
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') reset()
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }
        }}
      />
      {error && <p role="alert">회고를 저장하지 못했어요.</p>}
    </form>
  )
}

function Plan({ goal, update }: { goal: Goal; update: ViewProps['update'] }) {
  const [draft, setDraft] = useState<string | null>(null)
  if (draft === null) {
    return (
      <button className="cal-link cal-change" onClick={() => setDraft(goal.action)}>
        {goal.action}
        <Pencil size={16} aria-label="다음 한 걸음 수정" />
      </button>
    )
  }

  const text = normalizeWord(draft)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!text || text.length > TEXT_LIMIT) return
        update((current) => setWeeklyPlan(current, goal.month, text))
        setDraft(null)
      }}
    >
      <input
        aria-label="다음 한 걸음"
        value={draft}
        autoFocus
        maxLength={TEXT_LIMIT}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) {
            if (event.key === 'Enter') event.preventDefault()
          } else if (event.key === 'Escape') setDraft(null)
        }}
      />
      <button type="button" aria-label="취소" onClick={() => setDraft(null)}>
        <X size={17} aria-hidden />
      </button>
      <button type="submit" className="cal-leaf" disabled={!text || text.length > TEXT_LIMIT}>
        저장
      </button>
    </form>
  )
}

export default function WeekView({
  date,
  today,
  data,
  navigate,
  editGoal,
  update,
  heading,
}: ViewProps & { heading: ReactNode }) {
  const dates = useMemo(() => weekDates(date), [date])
  const months = [...new Set(dates.map(monthKey))]
  const plans = months.flatMap((month) => {
    const goal = data.goals[month]
    if (!goal) return []
    const days = dates.filter(
      (day) => monthKey(day) === month && data.entries[day]?.goalLink?.goalId === goal.id,
    ).length
    return [{ goal, days }]
  })

  return (
    <section className="calendar week-book" aria-label="일주일의 기록">
      <div className="left-page">
        {heading}
        <div className="cal-week">
          {dates.map((day, index) => {
            const entry = data.entries[day]
            const goal = data.goals[monthKey(day)]
            const practiced = goal && entry?.goalLink?.goalId === goal.id
            return (
              <button
                className="cal-row"
                key={day}
                aria-current={day === today ? 'date' : undefined}
                aria-pressed={day === date}
                onClick={() => navigate(day, 'day')}
              >
                <time dateTime={day}>
                  <b>
                    {Number(day.slice(5, 7))}.{Number(day.slice(8))}
                  </b>
                  {'일월화수목금토'[index]}
                </time>
                <RecordLines lines={entry?.words.map(displayWord) ?? []} />
                {practiced ? (
                  <span className="cal-mark" aria-label={goal.value + ' 실천'}>
                    <Bookmark size={16} fill="currentColor" aria-hidden />
                    {plans.length > 1 && goal.value}
                  </span>
                ) : (
                  <ChevronRight size={15} color="var(--muted)" aria-hidden />
                )}
              </button>
            )
          })}
        </div>
      </div>
      <div className="right-page" key={dates[0]}>
        <WeekTasks data={data} update={update} date={date} dates={dates} navigate={navigate} />
        <Reflection start={dates[0]} data={data} update={update} />
        {plans.map(({ goal, days }) => (
          <section key={goal.id} className="cal-plan">
            <div className="cal-strip">
              <button className="cal-link cal-topic cal-leaf" onClick={() => editGoal(goal.month)}>
                <Bookmark size={16} fill="currentColor" aria-hidden />
                {Number(goal.month.slice(5))}월의 {goal.value}
                {goal.completed && (
                  <>
                    <Check size={16} aria-hidden /> 이뤘어요
                  </>
                )}
              </button>
              <span className="cal-link cal-leaf">이 주에 실천한 날 {days}일</span>
            </div>
            <p>{goal.completed ? '이룬 목표' : '다음 한 걸음'}</p>
            {goal.completed ? (
              <button className="cal-link cal-change" onClick={() => editGoal(goal.month)}>
                {goal.title}
                <Pencil size={16} aria-label="수정" />
              </button>
            ) : (
              <Plan key={goal.updatedAt} goal={goal} update={update} />
            )}
          </section>
        ))}
      </div>
    </section>
  )
}
