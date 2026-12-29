import { expect, test } from 'vitest'
import { addLog, displayWord, migrateTask, toggleInspiration, toggleTask } from './bullets'
import { emptyDiary } from './diary'
import { WORD_LIMIT } from './limits'
import {
  addHabit,
  addPlan,
  assignPlan,
  carryPlan,
  editPlan,
  futurePlans,
  monthPlans,
  removeHabit,
  removePlan,
  scheduleTask,
  setReflection,
  toggleHabit,
  togglePlan,
} from './planner'
import { validateDiary } from './validation'

const month = '2026-12'
const first = '2026-12-28'
const second = '2026-12-29'
const nextMonth = '2027-01'

test('assigning a plan moves its original row so its task state and text stay in sync', () => {
  const pending = addPlan(emptyDiary(), month, ' 책 읽기 ')
  const task = monthPlans(pending, month)[0].word
  expect(addPlan(pending, month, '책 읽기')).toBe(pending)
  expect(assignPlan(pending, month, task.id, '2027-01-01')).toBe(pending)

  const assigned = assignPlan(pending, month, task.id, first)
  expect(assigned.books[month].plans).toEqual([])
  expect(monthPlans(assigned, month)).toEqual([{ word: { ...task, planMonth: month }, day: first }])
  expect(validateDiary(assigned)).toEqual(assigned)

  const completed = toggleTask(assigned, first, task.id)
  expect(monthPlans(completed, month)[0].word.bullet).toBe('done')
  const edited = editPlan(togglePlan(completed, month, task.id), month, task.id, '두 쪽 읽기')
  expect(edited.entries[first].words[0]).toMatchObject({ id: task.id, text: '두 쪽 읽기', bullet: 'task' })

  const reassigned = assignPlan(edited, month, task.id, second)
  expect(reassigned.entries[first]).toBeUndefined()
  expect(reassigned.entries[second].words[0].id).toBe(task.id)
  const removed = removePlan(reassigned, month, task.id)
  expect(removed.entries[second]).toBeUndefined()
  expect(monthPlans(removed, month)).toEqual([])
  expect(removePlan(removed, month, task.id)).toBe(removed)
})

test('carrying and daily migration preserve inspiration and count only successful moves', () => {
  const pending = addPlan(emptyDiary(), month, '책 읽기')
  const { id } = pending.books[month].plans[0]
  const assigned = toggleInspiration(assignPlan(pending, month, id, first), first, id)
  expect(displayWord(assigned.entries[first].words[0])).toBe('! • 책 읽기')
  const migrated = migrateTask(assigned, first, second, id)
  const moved = migrated.entries[second].words[0]
  expect(moved).toMatchObject({ bullet: 'task', inspired: true, planMonth: month, moves: 1 })
  expect(migrated.entries[first].words[0].bullet).toBe('migrated')
  expect(migrated.entries[first].words[0].planMonth).toBeUndefined()
  expect(monthPlans(migrated, month)).toEqual([{ word: moved, day: second }])
  expect(migrateTask(migrated, first, second, id)).toBe(migrated)

  const blocked = addPlan(migrated, nextMonth, '책 읽기')
  expect(carryPlan(blocked, month, moved.id, nextMonth)).toBe(blocked)
  const carried = carryPlan(migrated, month, moved.id, nextMonth)
  expect(carried.entries[second].words[0].bullet).toBe('migrated')
  expect(carried.books[nextMonth].plans[0]).toMatchObject({
    text: '책 읽기',
    bullet: 'task',
    inspired: true,
    moves: 2,
  })
  expect(carried.books[nextMonth].plans[0].planMonth).toBeUndefined()
  expect(validateDiary(carried)).toEqual(carried)
})

test('migrating an assigned plan across months archives the original and moves its active plan', () => {
  const pending = addPlan(emptyDiary(), month, '책 읽기')
  const { id } = pending.books[month].plans[0]
  const assigned = assignPlan(pending, month, id, first)
  const nextDay = '2027-01-02'
  const duplicate = addPlan(assigned, nextMonth, '책 읽기')
  expect(migrateTask(duplicate, first, nextDay, id)).toBe(duplicate)

  const moved = migrateTask(assigned, first, nextDay, id)
  const original = moved.entries[first].words[0]
  const destination = moved.entries[nextDay].words[0]
  expect(original).toMatchObject({ id, bullet: 'migrated', planMonth: month })
  expect(destination).toMatchObject({ bullet: 'task', planMonth: nextMonth, moves: 1 })
  expect(monthPlans(moved, month)).toEqual([{ word: original, day: first }])
  expect(monthPlans(moved, nextMonth)).toEqual([{ word: destination, day: nextDay }])
  expect(validateDiary(moved)).toEqual(moved)
})

test('scheduling preserves the source and creates an active undated or assigned task', () => {
  const input = addLog(emptyDiary(), first, ['책 읽기'], 'task')
  const { id } = input.entries[first].words[0]
  const source = toggleInspiration(input, first, id)
  expect(scheduleTask(source, first, id, first)).toBe(source)
  expect(scheduleTask(source, first, id, '2026-11')).toBe(source)
  const blocked = addLog(source, second, ['책 읽기'], 'task')
  expect(scheduleTask(blocked, first, id, second)).toBe(blocked)
  const full = addLog(
    source,
    second,
    Array.from({ length: WORD_LIMIT }, (_, index) => `항목 ${index}`),
    'task',
  )
  expect(scheduleTask(full, first, id, second)).toBe(full)

  const undated = scheduleTask(source, first, id, nextMonth)
  expect(undated.entries[first].words[0]).toMatchObject({ id, bullet: 'scheduled', scheduledFor: nextMonth })
  expect(displayWord(undated.entries[first].words[0])).toBe('! ‹ 책 읽기')
  expect(undated.books[nextMonth].plans[0]).toMatchObject({ bullet: 'task', inspired: true, text: '책 읽기' })
  expect(undated.books[nextMonth].plans[0].id).not.toBe(id)
  expect(validateDiary(undated)).toEqual(undated)

  const dated = scheduleTask(source, first, id, second)
  expect(monthPlans(dated, month)).toEqual([{ word: dated.entries[second].words[0], day: second }])
  expect(dated.entries[first].words[0].scheduledFor).toBe(second)
  expect(dated.entries[second].words[0]).toMatchObject({ bullet: 'task', inspired: true, planMonth: month })
  expect(validateDiary(dated)).toEqual(dated)
})

test('rescheduling an assigned plan leaves one monthly row when staying in the same month', () => {
  const pending = addPlan(emptyDiary(), month, '책 읽기')
  const { id } = pending.books[month].plans[0]
  const assigned = assignPlan(pending, month, id, first)

  const dated = scheduleTask(assigned, first, id, second)
  const original = dated.entries[first].words[0]
  expect(original).toMatchObject({ id, bullet: 'scheduled', scheduledFor: second })
  expect(original.planMonth).toBeUndefined()
  expect(monthPlans(dated, month)).toEqual([{ word: dated.entries[second].words[0], day: second }])
  expect(validateDiary(dated)).toEqual(dated)

  const undated = scheduleTask(assigned, first, id, month)
  expect(undated.entries[first].words[0].planMonth).toBeUndefined()
  expect(monthPlans(undated, month)).toEqual([{ word: undated.books[month].plans[0] }])
  expect(validateDiary(undated)).toEqual(undated)
})

test('rescheduling across months keeps history and rejects an existing destination plan for either target form', () => {
  const pending = addPlan(emptyDiary(), month, '책 읽기')
  const { id } = pending.books[month].plans[0]
  const assigned = assignPlan(pending, month, id, first)
  const nextDay = '2027-01-02'
  const duplicate = addPlan(assigned, nextMonth, '책 읽기')
  const assignedDuplicate = assignPlan(
    duplicate,
    nextMonth,
    duplicate.books[nextMonth].plans[0].id,
    '2027-01-01',
  )
  expect(scheduleTask(assignedDuplicate, first, id, nextDay)).toBe(assignedDuplicate)
  expect(scheduleTask(duplicate, first, id, nextMonth)).toBe(duplicate)

  const dated = scheduleTask(assigned, first, id, nextDay)
  const original = dated.entries[first].words[0]
  expect(original).toMatchObject({ id, bullet: 'scheduled', scheduledFor: nextDay, planMonth: month })
  expect(monthPlans(dated, month)).toEqual([{ word: original, day: first }])
  expect(monthPlans(dated, nextMonth)).toEqual([{ word: dated.entries[nextDay].words[0], day: nextDay }])

  const undated = scheduleTask(assigned, first, id, nextMonth)
  expect(undated.entries[first].words[0].planMonth).toBe(month)
  expect(monthPlans(undated, nextMonth)).toEqual([{ word: undated.books[nextMonth].plans[0] }])
  expect(validateDiary(dated)).toEqual(dated)
  expect(validateDiary(undated)).toEqual(undated)
})

test('habits only keep dates in their month and reflections live in the week start month', () => {
  const registered = addHabit(emptyDiary(), month, '스트레칭')
  const [habit] = registered.books[month].habits
  expect(addHabit(registered, month, '스트레칭')).toBe(registered)
  expect(toggleHabit(registered, month, habit.id, '2027-01-01')).toBe(registered)
  const checked = toggleHabit(toggleHabit(registered, month, habit.id, second), month, habit.id, first)
  expect(checked.books[month].habits[0].days).toEqual([first, second])
  expect(toggleHabit(checked, month, habit.id, second).books[month].habits[0].days).toEqual([first])
  expect(setReflection(checked, first, '월요일')).toBe(checked)

  const sunday = '2026-12-27'
  const reflected = setReflection(checked, sunday, ' 좋아했던 순간\n다음에 할 일 ')
  expect(reflected.books[month].reflections[sunday]).toBe('좋아했던 순간\n다음에 할 일')
  expect(reflected.books[nextMonth]).toBeUndefined()
  expect(validateDiary(reflected)).toEqual(reflected)
  const cleared = removeHabit(setReflection(reflected, sunday, ' '), month, habit.id)
  expect(cleared.books[month].habits).toEqual([])
  expect(cleared.books[month].reflections).toEqual({})
})

test('backups support legacy books and reject malformed planner data and duplicate plan identity', () => {
  const { books, ...legacy } = emptyDiary()
  expect(validateDiary(legacy).books).toEqual(books)
  const pending = addPlan(emptyDiary(), month, '책 읽기')
  const [plan] = pending.books[month].plans
  const assigned = assignPlan(pending, month, plan.id, first)
  expect(() => validateDiary({ ...assigned, books: pending.books })).toThrow()
  for (const changes of [
    { inspired: 'yes' },
    { moves: -1 },
    { moves: 1.5 },
    { planMonth: '2026-13' },
    { scheduledFor: second },
    { bullet: 'scheduled' },
    { bullet: 'scheduled', scheduledFor: '2026-02-29' },
  ]) {
    const entry = assigned.entries[first]
    const invalid = { ...entry, words: [{ ...entry.words[0], ...changes }] }
    expect(() => validateDiary({ ...assigned, entries: { [first]: invalid } })).toThrow()
  }
  const book = {
    month,
    plans: [],
    habits: [{ id: 'habit', text: '운동', days: ['2027-01-01'] }],
    reflections: {},
  }
  expect(() => validateDiary({ ...assigned, books: { [month]: book } })).toThrow()
  expect(() =>
    validateDiary({
      ...assigned,
      books: { [month]: { ...book, habits: [], reflections: { [first]: '월요일' } } },
    }),
  ).toThrow()
})

test('future log includes monthly plans and upcoming daily tasks and events exactly once', () => {
  let data = addPlan(emptyDiary(), month, '영화', second)
  expect(monthPlans(data, month)[0].day).toBe(second)
  expect(addPlan(data, month, '내년', '2027-01-02')).toBe(data)
  data = addLog(data, first, ['과거'], 'task')
  data = addLog(data, second, ['모임'], 'event')
  data = addLog(data, second, ['산책'], 'task')
  data = addLog(data, second, ['감상'], undefined)
  data = addPlan(data, nextMonth, '연초')
  const plans = futurePlans(data, [month, nextMonth], first)
  expect(plans.get(month)?.map((p) => p.word.text)).toEqual(['영화', '모임', '산책'])
  expect(plans.get(nextMonth)?.map((p) => p.word.text)).toEqual(['연초'])
})

test('월별 계획은 다른 달의 배정도 유지하며 변경 전후 목록이 섞이지 않는다', () => {
  const book = addPlan(emptyDiary(), month, '원래 계획')
  const plan = book.books[month].plans[0]
  const day = '2027-01-02'
  const data = {
    ...emptyDiary(),
    entries: { [day]: { date: day, words: [{ ...plan, planMonth: month }], updatedAt: 1 } },
  }
  expect(monthPlans(data, month)[0].day).toBe(day)
  const completed = togglePlan(data, month, plan.id)
  expect(monthPlans(completed, month)[0].word.bullet).toBe('done')
  expect(monthPlans(data, month)[0].word.bullet).toBe('task')
  expect(monthPlans(completed, nextMonth)).toEqual([])
})
