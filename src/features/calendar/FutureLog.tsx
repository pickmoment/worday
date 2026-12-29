import { ArrowUpRight, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { displayWord } from '../../domain/bullets'
import { addMonths, monthKey } from '../../domain/dates'
import { recordedMonthDate } from '../../domain/diary'
import { futurePlans } from '../../domain/planner'
import type { ViewProps } from '../../domain/types'
import { PlanInput } from './MonthlyPlans'
import './calendar.css'
import './future.css'

function label(month: string) {
  return month.slice(0, 4) + '년 ' + Number(month.slice(5)) + '월'
}

export default function FutureLog({
  date,
  today,
  data,
  update,
  navigate,
  close,
}: ViewProps & { close: () => void }) {
  const start = monthKey(date) > '9998-07' ? '9998-07' : monthKey(date)
  const months = Array.from({ length: 6 }, (_, index) => monthKey(addMonths(start, index)))

  const groups = futurePlans(data, months, today)
  function monthSection(month: string) {
    const plans = groups.get(month) ?? []
    const name = label(month)
    const open = () => {
      const target =
        monthKey(date) === month
          ? date
          : monthKey(today) === month
            ? today
            : recordedMonthDate(month, data.entries)
      navigate(target, 'month')
    }
    return (
      <section className="future-month" aria-label={name} key={month}>
        <h2>
          <button onClick={open} aria-label={name + ' 열기'}>
            <span>{month.slice(0, 4)}</span>
            {Number(month.slice(5))}월
            <ArrowUpRight size={16} aria-hidden />
          </button>
        </h2>
        {plans.map(({ word, day }) => (
          <button
            key={(day ?? month) + word.id}
            className="future-line"
            data-status={word.bullet}
            onClick={() => (day ? navigate(day, 'day') : open())}
          >
            <span>{displayWord(word)}</span>
            {day && <time dateTime={day}>{Number(day.slice(8))}일</time>}
          </button>
        ))}
        <PlanInput month={month} data={data} update={update} label={name + ' 계획'} pickDate />
      </section>
    )
  }

  return (
    <section className="calendar future-log" aria-label="퓨처 로그">
      <div className="left-page">
        <header>
          <h1>퓨처 로그</h1>
          <button onClick={close} aria-label="월간으로 돌아가기" title="월간으로 돌아가기">
            <X size={19} aria-hidden />
          </button>
        </header>
        <div className="future-range">
          <button
            disabled={start < '0001-07'}
            onClick={() => navigate(addMonths(date, -6), 'future')}
            aria-label="이전 6개월"
          >
            <ChevronLeft size={19} aria-hidden />
          </button>
          <span aria-live="polite">
            {label(start)} – {label(months[5])}
          </span>
          <button
            disabled={start >= '9998-07'}
            onClick={() => navigate(addMonths(start, 6), 'future')}
            aria-label="다음 6개월"
          >
            <ChevronRight size={19} aria-hidden />
          </button>
        </div>
        <div className="future-group">{months.slice(0, 3).map(monthSection)}</div>
      </div>
      <div className="right-page">
        <div className="future-group">{months.slice(3).map(monthSection)}</div>
      </div>
    </section>
  )
}
