import { useMemo, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { displayWord } from '../../domain/bullets'
import { fiveYears, isDateKey, monthKey, parseDateKey } from '../../domain/dates'
import { normalizeWord } from '../../domain/diary'
import type { DiaryData, ViewProps } from '../../domain/types'
import { extractTags } from '../index/collections'
import './calendar.css'
import './years.css'

const filters = ['전체', '중요', '완료·실천', '영감', '반복'] as const
type Filter = (typeof filters)[number]

function sameDayLines(data: DiaryData, day: string, today: string, filter: Filter) {
  if (!isDateKey(day) || day > today) return []
  const entry = data.entries[day]
  const month = monthKey(day)
  const goal = data.goals[month]
  const words = (entry?.words ?? []).map((word) => {
    const linked = goal && entry?.goalLink?.goalId === goal.id && entry.goalLink.wordId === word.id
    let label = displayWord(word)
    if (linked && filter === '완료·실천') {
      label += ' (' + (goal.completed ? '이룬 목표' : '목표 실천') + ' · ' + goal.title + ')'
    }
    return {
      text: word.text,
      label,
      important: !!word.important,
      done: word.bullet === 'done' || !!linked,
      inspired: word.bullet === 'idea' || !!word.inspired,
    }
  })
  const habits = (data.books[month]?.habits ?? [])
    .filter((habit) => habit.days.includes(day))
    .map(({ text }) => ({ text, label: '✓ ' + text, important: false, done: true, inspired: false }))
  return [...words, ...habits]
}

function summariesFor(data: DiaryData, dates: string[], today: string, filter: Filter) {
  const years = dates.map((day) => sameDayLines(data, day, today, filter))
  const counts = new Map<string, number>()
  const knownKeys = new Map<string, string[]>()
  const keys = (text: string) => {
    const cached = knownKeys.get(text)
    if (cached) return cached
    const values = [normalizeWord(text), ...extractTags(text)]
    knownKeys.set(text, values)
    return values
  }
  if (filter === '반복') {
    for (const lines of years) {
      // Count each phrase or tag once per year, even when multiple entries use it.
      const distinct = new Set(lines.flatMap((line) => keys(line.text)))
      for (const key of distinct) counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  return years.map((lines) =>
    lines
      .filter((line) => {
        switch (filter) {
          case '전체':
            return true
          case '중요':
            return line.important
          case '완료·실천':
            return line.done
          case '영감':
            return line.inspired
          case '반복':
            return keys(line.text).some((key) => (counts.get(key) ?? 0) > 1)
        }
      })
      .map((line) => line.label)
      .join(' · '),
  )
}

export default function YearsView({
  date,
  today,
  data,
  navigate,
  heading,
}: ViewProps & { heading: ReactNode }) {
  const dates = useMemo(() => fiveYears(date), [date])
  const [filter, setFilter] = useState<Filter>('전체')
  const summaries = useMemo(() => summariesFor(data, dates, today, filter), [data, dates, today, filter])

  function yearEntry(day: string) {
    const valid = isDateKey(day)
    const year = day.slice(0, 4)
    const weekday = valid ? '일월화수목금토'[parseDateKey(day).getDay()] + '요일' : ''
    const summary = summaries[dates.indexOf(day)]

    return (
      <button
        className="year-entry"
        key={day}
        aria-label={valid && !summary ? day + ' 일기' : undefined}
        aria-current={day === today ? 'date' : undefined}
        disabled={!valid || day > today}
        onClick={() => navigate(day, 'day')}
      >
        <span className="year-caption">
          <time dateTime={valid ? day : year}>{year}년</time>
          {valid ? weekday : '2월 29일이 없는 해'}
          {day === today && <span>오늘</span>}
          {valid && <ChevronRight size={16} aria-hidden />}
        </span>
        <span className="year-lines">{summary && <span className="year-writing">{summary}</span>}</span>
      </button>
    )
  }

  return (
    <section className="calendar cal-years" aria-label="5년 일기">
      <div className="left-page">
        <div className="years-heading">
          {heading}
          <div className="years-period">
            <h2>
              {dates[0].slice(0, 4)} — {date.slice(0, 4)}
            </h2>
            <form
              key={date}
              onSubmit={(event) => {
                event.preventDefault()
                const value = new FormData(event.currentTarget).get('date')
                if (isDateKey(value) && value <= today && value >= '0001-01-01') navigate(value, 'years')
              }}
            >
              <input
                type="date"
                name="date"
                required
                defaultValue={date}
                min="0001-01-01"
                max={today}
                aria-label="5년 일기 기준 날짜"
              />
              <button type="submit">이동</button>
            </form>
          </div>
          <div className="years-filters" role="group" aria-label="5년 일기 필터">
            {filters.map((item) => (
              <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>
                {item}
              </button>
            ))}
          </div>
          {filter !== '전체' && !summaries.some(Boolean) && (
            <p className="years-no-match" role="status">
              이 날짜에 해당하는 기록이 없어요.
            </p>
          )}
        </div>
        {dates.slice(0, -3).map(yearEntry)}
      </div>
      <div className="right-page">{dates.slice(-3).map(yearEntry)}</div>
    </section>
  )
}
