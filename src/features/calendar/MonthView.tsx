import { useEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, Check, ChevronRight, Pencil, Plus, X } from 'lucide-react'
import { monthDates, monthKey, parseDateKey } from '../../domain/dates'
import { displayWord } from '../../domain/bullets'
import { findWordDates, getRepresentative } from '../../domain/diary'
import type { ViewProps } from '../../domain/types'
import { MonthlyPlans } from './MonthlyPlans'
import { RecordLines } from './RecordLines'
import type { ReactNode } from 'react'
import './calendar.css'
import './month.css'

const weekdays = [...'일월화수목금토']

type CalendarProps = ViewProps & { heading: ReactNode }
export default function MonthView(props: CalendarProps) {
  return <MonthPage key={monthKey(props.date)} {...props} />
}

function MonthPage(props: CalendarProps) {
  const { date, today, data, navigate, editGoal, heading } = props
  const [search, setSearch] = useState('')
  const [history, setHistory] = useState<'word' | 'practice' | null>(null)
  const collection = useRef<HTMLElement>(null)
  const [bookmarks, setBookmarks] = useState(false)
  const month = monthKey(date)
  const goal = data.goals[month]
  const entry = data.entries[date]
  const dates = useMemo(() => monthDates(month), [month])
  const practice = dates
    .filter((day) => monthKey(day) === month && goal && data.entries[day]?.goalLink?.goalId === goal.id)
    .reverse()
  const matches = useMemo(
    () => (history === 'word' && search ? findWordDates(data, search) : []),
    [data, search, history],
  )
  const monthHits = new Set(
    search
      ? dates.filter(
          (day) => monthKey(day) === month && data.entries[day]?.words.some((word) => word.text === search),
        )
      : [],
  )
  const records = history === 'word' ? matches : practice
  const label =
    Number(month.slice(5)) +
    '월 ' +
    Number(date.slice(8)) +
    '일 ' +
    weekdays[parseDateKey(date).getDay()] +
    '요일'

  useEffect(() => {
    if (history) collection.current?.focus()
  }, [history])

  function selectWord(text: string) {
    setSearch(search === text ? '' : text)
    setHistory(null)
  }

  return (
    <section className="calendar cal-month" aria-label="한 달의 기록">
      <div className="left-page">
        {heading}
        <div className="cal-grid" role="group" aria-label="날짜 선택">
          {weekdays.map((day) => (
            <span aria-hidden key={day}>
              {day}
            </span>
          ))}
          {dates.map((day) => {
            if (monthKey(day) !== month) return <span key={day} aria-hidden />
            const record = data.entries[day]
            const representative = getRepresentative(record)
            const word = representative && displayWord(representative)
            const hit = monthHits.has(day)
            const marked = bookmarks && practice.includes(day)
            const description = [
              day,
              word,
              search && (hit ? '검색 일치' : '검색 불일치'),
              marked && '실천한 날',
            ]
              .filter(Boolean)
              .join(', ')
            return (
              <button
                key={day}
                aria-label={description}
                aria-pressed={day === date}
                aria-current={day === today ? 'date' : undefined}
                className={hit ? 'cal-hit' : undefined}
                onClick={() => {
                  setHistory(null)
                  navigate(day, 'month')
                }}
              >
                <span className="cal-number">
                  {marked && <Bookmark size={12} fill="currentColor" aria-hidden />}
                  {Number(day.slice(8))}
                </span>
                <span className="cal-rep">{word}</span>
              </button>
            )
          })}
        </div>
        <div className="month-detail">
          <section aria-live="polite" className="cal-detail">
            <div className="cal-detail-body">
              <div className="cal-actions">
                <h3>{label}</h3>
                <button className="cal-link" onClick={() => navigate(date, 'day')}>
                  <Pencil size={14} aria-hidden />
                  {entry?.words.length
                    ? '수정'
                    : date === today
                      ? '오늘 기록하기'
                      : date > today
                        ? '이날 계획하기'
                        : '이날 기록하기'}
                </button>
              </div>
              {entry && (
                <div className="cal-words">
                  <RecordLines
                    lines={entry.words.map((word) => (
                      <span
                        key={word.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={search === word.text}
                        onClick={() => selectWord(word.text)}
                        onKeyDown={(event) => {
                          if (event.key !== 'Enter' && event.key !== ' ') return
                          event.preventDefault()
                          if (!event.repeat) selectWord(word.text)
                        }}
                      >
                        {displayWord(word)}
                      </span>
                    ))}
                  />
                </div>
              )}
            </div>
          </section>
        </div>

        {search && (
          <div className="cal-strip">
            <button className="cal-link cal-warm" onClick={() => selectWord(search)}>
              ‘{search}’ · 이달에 {monthHits.size}일
              <X size={16} aria-label="검색 해제" />
            </button>
            <button
              className="cal-link"
              aria-expanded={history === 'word'}
              onClick={() => setHistory(history === 'word' ? null : 'word')}
            >
              다른 달도 보기 <ChevronRight size={15} aria-hidden />
            </button>
          </div>
        )}
      </div>
      <div className="right-page">
        <MonthlyPlans {...props} />
        <div className="cal-strip goal-secondary">
          {goal ? (
            <>
              <button
                className="cal-link cal-topic cal-leaf"
                aria-pressed={bookmarks}
                onClick={() => setBookmarks(!bookmarks)}
              >
                <Bookmark size={16} fill={bookmarks ? 'currentColor' : 'none'} aria-hidden />
                {goal.value}
              </button>
              <button className="cal-link cal-goal" onClick={() => editGoal(month)}>
                {goal.completed && (
                  <span className="cal-complete">
                    <Check size={15} aria-hidden /> 이뤘어요
                  </span>
                )}
                {goal.title}
                <Pencil size={14} aria-label="목표 수정" />
              </button>
              <button
                className="cal-link cal-leaf"
                aria-expanded={history === 'practice'}
                onClick={() => setHistory(history === 'practice' ? null : 'practice')}
              >
                실천한 날 {practice.length}일 <ChevronRight size={15} aria-hidden />
              </button>
            </>
          ) : (
            <button className="cal-link cal-leaf" onClick={() => editGoal(month)}>
              <Plus size={17} aria-hidden /> 이달의 중심 목표
            </button>
          )}
        </div>

        {history && (
          <section ref={collection} className="cal-history" tabIndex={-1} aria-labelledby="cal-history-title">
            <div className="cal-strip">
              <h3 id="cal-history-title">
                {history === 'word' ? '같은 기록이 있는 날 · ‘' + search + '’' : '이번 달에 실천한 날'}
              </h3>
              <button className="cal-link" onClick={() => setHistory(null)} aria-label="모아보기 닫기">
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="cal-list">
              {records.length === 0 && <p>아직 기록이 없어요.</p>}
              {records.map((day) => (
                <button key={day} className="cal-row" onClick={() => navigate(day, 'day')}>
                  <time dateTime={day}>{day.replaceAll('-', '.')}</time>
                  <RecordLines lines={data.entries[day].words.map(displayWord)} />
                  <ChevronRight size={15} aria-hidden />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </section>
  )
}
