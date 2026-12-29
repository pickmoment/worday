import { useMemo } from 'react'
import { ArrowRight, PenLine } from 'lucide-react'
import { parseDateKey } from '../../domain/dates'
import { logProblem, migrateTask } from '../../domain/bullets'
import type { ViewProps, Word } from '../../domain/types'
import { Keepsake } from '../../ui/Keepsake'
import { LogRows } from './LogRows'

type Props = Pick<ViewProps, 'data' | 'date' | 'today' | 'navigate' | 'update'> & {
  notify: (message: string) => void
}

export function Review({ data, date, today, navigate, update, notify }: Props) {
  const { last, older } = useMemo(() => {
    const dates = Object.keys(data.entries)
      .filter((day) => day < date && data.entries[day].words.length)
      .sort()
      .reverse()
    const [last, ...before] = dates
    const older = before.flatMap((day) =>
      data.entries[day].words.filter((w) => w.bullet === 'task').map((word) => ({ day, word })),
    )
    return { last, older }
  }, [date, data.entries])
  const previous = data.entries[last]
  if (!previous)
    return (
      <article className="left-page empty-leaf" aria-hidden="true">
        <div className="past-lines" />
        <Keepsake />
      </article>
    )
  const dt = parseDateKey(last)
  const read = () => navigate(last, 'day')
  function carry(from: string, word: Word) {
    const problem = logProblem(data, date, [word])
    if (problem) {
      notify(problem)
      return
    }
    const next = migrateTask(data, from, date, word.id)
    if (next === data) {
      notify('이달에 같은 계획이 있어요.')
      return
    }
    update((d) => (d === data ? next : migrateTask(d, from, date, word.id)))
    notify('')
  }
  return (
    <article className="left-page history-leaf" aria-label="지난 기록">
      <div className="page-heading">
        <div className="year-mark">
          {last.slice(0, 4)} <span>/</span> {dt.toLocaleDateString('en-US', { month: 'long' })}
        </div>
        <button className="past-title" aria-label={last + ' 일기'} onClick={read}>
          <h2>
            {dt.getMonth() + 1}월 {dt.getDate()}일 <span>{'일월화수목금토'[dt.getDay()]}요일</span>
          </h2>
          <PenLine size={17} />
        </button>
      </div>
      {older.length > 0 && (
        <details className="pending">
          <summary>더 이전의 할 일 · {older.length}</summary>
          <div>
            {older.map(({ day, word }) => (
              <div key={day + word.id}>
                <button onClick={() => navigate(day, 'day')}>
                  <time>{day.slice(2).replaceAll('-', '.')}</time>
                  {word.text}
                </button>
                <button className="carry" onClick={() => carry(day, word)}>
                  {date === today ? '오늘로 ' : ''}이월
                  <ArrowRight size={14} />
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
      <div className="past-lines">
        <LogRows entry={previous} update={update} open={read} carry={(w) => carry(last, w)} />
      </div>
      <Keepsake />
    </article>
  )
}
