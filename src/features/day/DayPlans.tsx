import { DeferredDetails } from '../../ui/DeferredDetails'
import { memo, useState } from 'react'
import { ArrowUpRight, Check } from 'lucide-react'
import { logProblem, migrateTask } from '../../domain/bullets'
import { addDays, addMonths, monthKey } from '../../domain/dates'
import { assignPlan, scheduleTask, toggleHabit } from '../../domain/planner'
import type { Change, ViewProps, Word } from '../../domain/types'
import { Dialog } from '../../ui/Dialog'
import './dayPlans.css'

type Props = Pick<ViewProps, 'data' | 'update' | 'date' | 'today'>

export const DayMargin = memo(function DayMargin({
  data,
  update,
  date,
  today,
  notify,
}: Props & { notify: (problem: string) => void }) {
  const month = monthKey(date)
  const book = data.books[month]
  if (!book) return null
  const plans = book.plans.filter((plan) => plan.bullet === 'task')
  const habits = date <= today ? book.habits : []
  if (!plans.length && !habits.length) return null

  return (
    <aside className="day-margin">
      {plans.length > 0 && (
        <DeferredDetails summary={'이달의 계획 · ' + plans.length}>
          {() =>
            plans.map((plan) => (
              <button
                key={plan.id}
                aria-label={plan.text + ' 이날로 가져오기'}
                onClick={() => {
                  const problem = logProblem(data, date, [plan])
                  notify(problem ?? '')
                  if (!problem) update((d) => assignPlan(d, month, plan.id, date))
                }}
              >
                <ArrowUpRight size={15} />
                {plan.text}
              </button>
            ))
          }
        </DeferredDetails>
      )}
      {habits.map((habit) => {
        const checked = habit.days.includes(date)
        return (
          <button
            key={habit.id}
            aria-pressed={checked}
            aria-label={habit.text + ' 실천'}
            onClick={() => update((d) => toggleHabit(d, month, habit.id, date))}
          >
            <span>{checked && <Check size={14} />}</span>
            {habit.text}
          </button>
        )
      })}
    </aside>
  )
})

export function TaskDestination({
  data,
  update,
  date,
  today,
  word,
  mode,
  close,
}: Props & { word: Word; mode: 'carry' | 'schedule'; close: () => void }) {
  const [monthly, setMonthly] = useState(false)
  const [problem, setProblem] = useState('')
  const carry = mode === 'carry'
  const first = addDays(date, 1)
  const base = date < today ? (carry ? today : addDays(today, 1)) : first
  const initial = monthly ? monthKey(addMonths(date < today ? today : date, 1)) : base
  const label = carry ? '이월' : '예약'
  return (
    <Dialog title={'할 일 ' + label} close={close}>
      <form
        className="task-destination"
        onSubmit={(e) => {
          e.preventDefault()
          const to = String(new FormData(e.currentTarget).get('to'))
          const change: Change = (d) =>
            carry ? migrateTask(d, date, to, word.id) : scheduleTask(d, date, word.id, to)
          const next = change(data)
          if (next === data) {
            setProblem(
              (!monthly && logProblem(data, to, [word])) || '같은 계획이 있거나 옮길 수 없는 날짜예요.',
            )
            return
          }
          update((d) => (d === data ? next : change(d)))
          close()
        }}
      >
        <p>{word.text}</p>
        {!carry && (
          <div>
            {[false, true].map((value) => (
              <button
                type="button"
                key={String(value)}
                aria-pressed={monthly === value}
                onClick={() => {
                  setMonthly(value)
                  setProblem('')
                }}
              >
                {value ? '월만' : '날짜'}
              </button>
            ))}
          </div>
        )}
        <div>
          <input
            key={String(monthly)}
            name="to"
            type={monthly ? 'month' : 'date'}
            required
            min={monthly ? monthKey(date) : first}
            max={monthly ? '9998-12' : '9998-12-31'}
            defaultValue={initial}
            aria-label={label + (monthly ? '할 월' : '할 날짜')}
            onChange={() => setProblem('')}
          />
          <button className="primary" type="submit">
            {label}
          </button>
        </div>
        {problem && <div role="alert">{problem}</div>}
      </form>
    </Dialog>
  )
}
