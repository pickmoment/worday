import { memo, useMemo, useState, type KeyboardEvent } from 'react'
import { CalendarPlus, Check, Ellipsis, Plus, Trash2, X } from 'lucide-react'
import { addMonths, monthDays, monthKey } from '../../domain/dates'
import { PriorityMark } from '../../ui/PriorityMark'
import { bulletGlyph } from '../../domain/bullets'
import { TEXT_LIMIT } from '../../domain/limits'
import {
  addHabit,
  addPlan,
  assignPlan,
  carryPlan,
  editPlan,
  monthPlans,
  removeHabit,
  removePlan,
  toggleHabit,
  togglePlan,
  togglePlanPriority,
} from '../../domain/planner'
import type { Change, Habit, ViewProps, Word } from '../../domain/types'
import './plans.css'

type BookProps = Pick<ViewProps, 'data' | 'update'> & { month: string }

function commit({ data, update }: BookProps, change: Change) {
  const next = change(data)
  if (next === data) return false
  update((current) => (current === data ? next : change(current)))
  return true
}

function compose(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault()
}

export function PlanInput(props: BookProps & { label: string; habit?: boolean; pickDate?: boolean }) {
  const [text, setText] = useState('')
  const [error, setError] = useState(false)
  const { label, habit, month } = props
  const [selected, choose] = useState('')
  const choices = useMemo(
    () =>
      props.pickDate
        ? monthDays(month).map((day) => (
            <option value={day} key={day}>
              {Number(day.slice(8))}일
            </option>
          ))
        : null,
    [month, props.pickDate],
  )
  const add: Change = (d) => (habit ? addHabit(d, month, text) : addPlan(d, month, text, selected))

  return (
    <>
      <form
        className="plan-entry"
        onSubmit={(event) => {
          event.preventDefault()
          if (!text.trim()) return
          const success = commit(props, add)
          if (success) {
            setText('')
            choose('')
          }
          setError(!success)
        }}
      >
        <span aria-hidden>{habit ? '○' : '•'}</span>
        <input
          value={text}
          aria-label={label}
          maxLength={TEXT_LIMIT}
          onKeyDown={compose}
          placeholder={habit ? '새 습관' : '계획 적기'}
          autoComplete="off"
          onChange={(event) => {
            setText(event.target.value)
            setError(false)
          }}
        />
        {props.pickDate && (
          <label className="plan-date" title="날짜 선택">
            {selected ? Number(selected.slice(8)) + '일' : <CalendarPlus size={16} aria-hidden />}
            <select
              aria-label={label + ' 날짜'}
              value={selected}
              onChange={(e) => {
                choose(e.target.value)
                setError(false)
              }}
            >
              <option value="">날짜 미정</option>
              {choices}
            </select>
          </label>
        )}
        <button type="submit" aria-label={label + ' 추가'} disabled={!text.trim()}>
          <Plus size={18} aria-hidden />
        </button>
      </form>
      {error && (
        <p className="plan-warning" role="alert">
          같은 내용이 있거나 더 추가할 수 없어요.
        </p>
      )}
    </>
  )
}

function PlanLine(
  props: BookProps & { word: Word; day?: string; days: string[]; select: (date: string) => void },
) {
  const { word, month, day, days, select } = props
  const [editing, setEditing] = useState<'edit' | 'menu' | 'remove'>()
  const [error, setError] = useState(false)
  const done = word.bullet === 'done'
  const inactive = !done && word.bullet !== 'task'
  const outsideMonth = day && monthKey(day) !== month
  const apply = (change: Change) => {
    const success = commit(props, change)
    if (success) setEditing(undefined)
    setError(!success)
    return success
  }
  const cancel = () => {
    setEditing(undefined)
    setError(false)
  }

  return (
    <div className="plan-line">
      {editing === 'edit' ? (
        <form
          className="plan-entry"
          onSubmit={(event) => {
            event.preventDefault()
            const text = String(new FormData(event.currentTarget).get('text')).trim()
            if (text === word.text) cancel()
            else apply((current) => editPlan(current, month, word.id, text))
          }}
        >
          <textarea
            rows={1}
            aria-label="계획 내용"
            name="text"
            required
            autoFocus
            defaultValue={word.text}
            maxLength={TEXT_LIMIT}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
              if (event.key === 'Escape') cancel()
            }}
          />
          <button type="submit" aria-label="계획 저장">
            <Check size={17} aria-hidden />
          </button>
          <button type="button" aria-label="취소" onClick={cancel}>
            <X size={17} aria-hidden />
          </button>
        </form>
      ) : (
        <div className="plan-main">
          <PriorityMark
            label={word.text}
            marked={word.important}
            toggle={() => apply((current) => togglePlanPriority(current, month, word.id))}
          />
          <button
            className="plan-check"
            aria-label={word.text + (done ? ' 완료 취소' : ' 완료')}
            disabled={inactive}
            aria-pressed={done}
            onClick={() => apply((current) => togglePlan(current, month, word.id))}
          >
            {bulletGlyph(word)}
          </button>
          <button
            className="plan-text"
            data-status={word.bullet}
            aria-label={word.text + ' 수정'}
            onClick={() => {
              setEditing('edit')
              setError(false)
            }}
          >
            {word.inspired && '! '}
            {word.text}
          </button>
          {!inactive && (
            <label className="plan-date" title="날짜 배정">
              {day ? (
                outsideMonth ? (
                  Number(day.slice(5, 7)) + '.' + Number(day.slice(8))
                ) : (
                  Number(day.slice(8)) + '일'
                )
              ) : (
                <CalendarPlus size={16} aria-hidden />
              )}
              <select
                value={day || ''}
                aria-label={word.text + ' 날짜 배정'}
                onChange={(event) => {
                  const target = event.target.value
                  if (apply((current) => assignPlan(current, month, word.id, target))) select(target)
                }}
              >
                <option disabled value="">
                  날짜 배정
                </option>
                {outsideMonth && <option value={day}>{day}</option>}
                {days.map((date) => (
                  <option value={date} key={date}>
                    {Number(date.slice(5, 7))}월 {Number(date.slice(8))}일
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            aria-label={word.text + ' 더보기'}
            aria-expanded={!!editing}
            onClick={() => (editing ? cancel() : setEditing('menu'))}
          >
            <Ellipsis size={18} aria-hidden />
          </button>
        </div>
      )}
      {editing === 'menu' && (
        <div className="plan-tools">
          {!inactive && !done && month < '9998-12' && (
            <button
              onClick={() =>
                apply((current) => carryPlan(current, month, word.id, monthKey(addMonths(month, 1))))
              }
            >
              다음 달로 이월
            </button>
          )}
          <button onClick={() => setEditing('remove')}>계획 삭제</button>
        </div>
      )}
      {editing === 'remove' && (
        <div className="plan-tools">
          {day && <span>일간 기록에서도 삭제돼요.</span>}
          <button onClick={cancel}>취소</button>
          <button onClick={() => apply((current) => removePlan(current, month, word.id))}>삭제 확인</button>
        </div>
      )}
      {error && (
        <p className="plan-warning" role="alert">
          같은 내용이나 이미 옮긴 계획이 있는지 확인해 주세요.
        </p>
      )}
    </div>
  )
}

function HabitLine(props: BookProps & { habit: Habit; date: string; today: string; days: string[] }) {
  const { habit, date, today, days, month } = props
  const [removing, setRemoving] = useState(false)
  const marked = habit.days.includes(date)
  return (
    <div className="habit-line">
      <div className="plan-main">
        <button
          className="habit-toggle"
          aria-pressed={marked}
          aria-label={habit.text + ' ' + date + ' 실천'}
          disabled={date > today}
          onClick={() => commit(props, (current) => toggleHabit(current, month, habit.id, date))}
        >
          <span aria-hidden>{marked && <Check size={14} />}</span>
          {habit.text}
        </button>
        <span className="habit-count">{habit.days.length}일</span>
        <button onClick={() => setRemoving(!removing)} aria-label={habit.text + ' 삭제'}>
          <Trash2 size={15} aria-hidden />
        </button>
      </div>
      <div
        className="habit-marks"
        aria-label={habit.text + ' 실천 기록 ' + habit.days.map((d) => Number(d.slice(8)) + '일').join(', ')}
        role="img"
      >
        {days.map((d) => (
          <span
            key={d}
            data-checked={habit.days.includes(d)}
            data-selected={d === date}
            title={Number(d.slice(8)) + '일' + (habit.days.includes(d) ? ' 실천' : '')}
          />
        ))}
      </div>
      {removing && (
        <div className="plan-tools">
          <span>이달의 실천 표시도 삭제돼요.</span>
          <button onClick={() => setRemoving(false)}>취소</button>
          <button onClick={() => commit(props, (current) => removeHabit(current, month, habit.id))}>
            삭제 확인
          </button>
        </div>
      )}
    </div>
  )
}

export const MonthlyPlans = memo(function MonthlyPlans({ date, today, data, update, navigate }: ViewProps) {
  const month = monthKey(date)
  const props = { month, data, update }
  const plans = useMemo(() => monthPlans(data, month), [data, month])
  const days = useMemo(() => monthDays(month), [month])
  const habits = data.books[month]?.habits || []

  return (
    <>
      <section className="monthly-plans">
        <h2>이달의 계획</h2>
        {plans.map(({ word, day }) => (
          <PlanLine
            key={word.id}
            {...props}
            word={word}
            day={day}
            days={days}
            select={(target) => navigate(target, 'month')}
          />
        ))}
        <PlanInput {...props} label="이달의 계획" />
      </section>
      <section className="monthly-habits" aria-label="습관">
        <header>
          <h2>습관</h2>
          <span>
            {Number(date.slice(5, 7))}월 {Number(date.slice(8))}일
          </span>
        </header>
        {habits.map((habit) => (
          <HabitLine key={habit.id} {...props} habit={habit} date={date} today={today} days={days} />
        ))}
        <PlanInput {...props} label="새 습관" habit />
      </section>
    </>
  )
})
