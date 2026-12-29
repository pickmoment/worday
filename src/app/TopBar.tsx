import { memo } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Settings, Search } from 'lucide-react'
import worday from '../assets/worday.svg'
import { parseDateKey, weekDates } from '../domain/dates'
import type { DiaryData, View } from '../domain/types'
import type { useNavigation } from './useNavigation'

const modes = [
  ['day', '일간'],
  ['week', '주간'],
  ['month', '월간'],
  ['years', '5년 일기'],
] as const
const formatting = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' })
function dateTitle(view: View, date: string) {
  const dt = parseDateKey(date)
  if (view === 'years') return formatting.format(dt)
  if (view === 'day')
    return (
      <>
        {formatting.format(dt)} <span>{'일월화수목금토'[dt.getDay()]}요일</span>
      </>
    )
  if (view === 'month') return dt.getFullYear() + '년 ' + (dt.getMonth() + 1) + '월'
  const days = weekDates(date)
  return formatting.format(parseDateKey(days[0])) + ' – ' + formatting.format(parseDateKey(days[6]))
}

type Navigation = ReturnType<typeof useNavigation>
export const TopBar = memo(function TopBar({
  nav,
  open,
}: {
  nav: Navigation
  open: (panel: 'settings' | 'index') => void
}) {
  const { date, today, view, navigate } = nav
  return (
    <header className="top">
      <button className="brand" aria-label="Worday 오늘 열기" onClick={() => navigate(today, 'day')}>
        <img src={worday} alt="" width="40" height="35" />
        <span>Worday</span>
      </button>
      <nav aria-label="일기 보기">
        {modes.map(([mode, label]) => (
          <button
            key={mode}
            aria-pressed={view === mode || (mode === 'month' && view === 'future')}
            onClick={() => navigate(date, mode)}
          >
            {label}
          </button>
        ))}
      </nav>
      <button
        className="icon-button index-tool"
        aria-label="색인"
        title="색인 · 기록 검색"
        onClick={() => open('index')}
      >
        <Search size={19} />
        <span>색인</span>
      </button>
      <button className="icon-button" aria-label="설정" title="설정" onClick={() => open('settings')}>
        <Settings size={21} />
      </button>
    </header>
  )
})

export function Period({ nav, entries }: { nav: Navigation; entries: DiaryData['entries'] }) {
  const { date, today, view, navigate, last, move } = nav
  const unit = { day: '날', week: '주', month: '달', years: '날', future: '달' }[view]
  return (
    <div className="page-heading">
      <div className="year-mark">
        {view === 'years' ? 'Five Years' : date.slice(0, 4)} <span aria-hidden="true"> / </span>{' '}
        {parseDateKey(date).toLocaleDateString('en-US', { month: 'long' })}
      </div>
      <div className="period">
        <button
          className="icon-button"
          disabled={date < '0001-02-01'}
          onClick={() => move(-1, entries)}
          aria-label={view === 'day' || view === 'years' ? '전날' : '이전 ' + unit}
        >
          <ChevronLeft />
        </button>
        <h1 aria-live="polite">
          {view === 'month' ? (
            <>
              <button
                className="year-toggle"
                aria-label="퓨처 로그 열기"
                onClick={() => navigate(date, 'future')}
              >
                {Number(date.slice(0, 4))}년<ChevronDown size={15} />
              </button>{' '}
              {Number(date.slice(5, 7))}월
            </>
          ) : (
            dateTitle(view, date)
          )}
        </h1>
        <button
          className="icon-button"
          disabled={last}
          onClick={() => move(1, entries)}
          aria-label={view === 'day' || view === 'years' ? '다음 날' : '다음 ' + unit}
        >
          <ChevronRight />
        </button>
        {(view === 'month'
          ? date.slice(0, 7) !== today.slice(0, 7)
          : view === 'week'
            ? !weekDates(date).includes(today)
            : date !== today) && (
          <button className="now" onClick={() => navigate(today, view)}>
            {view === 'day' || view === 'years' ? '오늘' : view === 'week' ? '이번 주' : '이번 달'}
          </button>
        )}
      </div>
    </div>
  )
}
