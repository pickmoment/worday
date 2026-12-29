import { describe, expect, test } from 'vitest'
import {
  addDays,
  addMonths,
  isDateKey,
  monthDates,
  monthDays,
  selectMonthDate,
  todayKey,
  weekDates,
} from './dates'
import {
  addWords,
  editWord,
  emptyDiary,
  findWordDates,
  getRepresentative,
  linkPractice,
  recordedMonthDate,
  recordPractice,
  removeWord,
  setGoal,
  setGoalStatus,
  setRepresentative,
  setWeeklyPlan,
  unlinkPractice,
  removeGoal,
} from './diary'
import { applyEdit, recordEdit } from './editHistory'
import { validateDiary } from './validation'

describe('local diary dates', () => {
  test('uses the local calendar and navigates across month and year boundaries', () => {
    expect(todayKey(new Date(2026, 11, 29, 0, 15))).toBe('2026-12-29')
    expect(weekDates('2026-12-29')).toEqual([
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ])
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect(addDays('1900-02-28', 1)).toBe('1900-03-01')
    expect(isDateKey('2026-02-29')).toBe(false)
    expect(isDateKey('2026-02-28\n')).toBe(false)
  })

  test('fills whole calendar weeks and picks the newest diary day within the month', () => {
    const dates = monthDates('2026-05')
    expect(dates).toHaveLength(42)
    expect(dates[0]).toBe('2026-04-26')
    expect(dates.at(-1)).toBe('2026-06-06')
    expect(selectMonthDate('2026-05', ['2026-05-23', '2026-04-30', '2026-05-11'])).toBe('2026-05-23')
    expect(selectMonthDate('2026-05', ['2026-05-23', '2026-05-11'], '2026-05-19')).toBe('2026-05-11')
    expect(selectMonthDate('2026-05', ['2026-04-30'])).toBe('2026-05-01')
  })
})

describe('diary edits', () => {
  const date = '2026-12-29'
  const month = '2026-12'

  test('removing a goal only detaches its practice links, keeping the written words', () => {
    const goal = setGoal(emptyDiary(), month, { value: '여유', title: '소설 읽기', action: '두 쪽 읽기' })
    const diary = recordPractice(recordPractice(goal, date), '2026-12-12')
    const result = validateDiary(removeGoal(diary, month))
    expect(result.goals).toEqual({})
    expect(Object.values(result.entries)).toHaveLength(2)
    for (const entry of Object.values(result.entries)) {
      expect(entry.goalLink).toBeUndefined()
      expect(entry.words[0].text).toBe('두 쪽 읽기')
    }
    expect(diary.entries[date].goalLink).toBeDefined()
  })

  test('deduplicates exact NFC matches, keeps spacing and finds nonrepresentative words', () => {
    const first = addWords(emptyDiary(), '2026-11-22', ['첫눈', '귤 두 알'])
    const second = addWords(first, date, [' 눈', ' 귤  두 알', '귤 두 알', '  눈'])
    const normalized = addWords(second, date, ['눈'.normalize('NFD')])
    expect(normalized).toBe(second)
    expect(second.entries[date].words.map((word) => word.text)).toEqual(['눈', '귤  두 알', '귤 두 알'])
    expect(findWordDates(second, ' 눈 ')).toEqual([date])
    expect(findWordDates(second, '귤 두 알')).toEqual([date, '2026-11-22'])
  })

  test('deleting a pinned and linked word falls back to the first word and undo restores its order', () => {
    const goal = setGoal(emptyDiary(), month, { value: '여유', title: '소설 읽기', action: '두 쪽 읽기' })
    const entered = addWords(goal, date, ['점심', '독서', '벤치'])
    const [first, reading, last] = entered.entries[date].words
    const prior = linkPractice(setRepresentative(entered, date, reading.id), date, reading.id)
    const edited = editWord(prior, date, reading.id, '소설')
    expect(getRepresentative(edited.entries[date])).toEqual({ id: reading.id, text: '소설' })
    const removed = removeWord(edited, date, reading.id)
    expect(getRepresentative(removed.entries[date])).toEqual(first)
    expect(removed.entries[date].goalLink).toBeUndefined()
    const change = recordEdit(edited, removed)
    if (change?.type !== 'record') throw new Error('missing deletion')
    const restored = applyEdit(removed, change.edit, 'undo')
    expect(restored.entries[date].words).toEqual([first, { id: reading.id, text: '소설' }, last])
    expect(restored.entries[date].goalLink).toEqual(edited.entries[date].goalLink)
    expect(removeWord(removeWord(removed, date, first.id), date, last.id).entries[date]).toBeUndefined()
  })

  test('keeps prior practice when the weekly action changes and counts completion separately', () => {
    const goal = setGoal(emptyDiary(), month, { value: '여유', title: '소설 읽기', action: '두 쪽 읽기' })
    const first = recordPractice(goal, date)
    expect(recordPractice(first, date)).toBe(first)
    const revised = setWeeklyPlan(first, month, '자기 전에 한 쪽 읽기')
    const second = recordPractice(revised, '2026-12-30')
    expect(second.entries[date].words[0].text).toBe('두 쪽 읽기')
    expect(second.entries['2026-12-30'].words[0].text).toBe('자기 전에 한 쪽 읽기')
    expect(second.goals[month].completed).toBe(false)
    expect(setGoalStatus(second, month, true).goals[month].completed).toBe(true)
    expect(unlinkPractice(second, date).entries[date].words).toEqual(first.entries[date].words)
  })

  test('validates dates, duplicate labels and dangling references before import', () => {
    const goal = setGoal(emptyDiary(), month, { value: '여유', title: '소설 읽기', action: '두 쪽 읽기' })
    const recorded = recordPractice(goal, date)
    expect(validateDiary(recorded)).toEqual(recorded)
    expect(() => validateDiary({ ...recorded, goals: {} })).toThrow()
    const entry = recorded.entries[date]
    expect(() =>
      validateDiary({ ...recorded, entries: { '2026-12-32': { ...entry, date: '2026-12-32' } } }),
    ).toThrow()
    const duplicated = { ...entry, words: [...entry.words, { id: 'copy', text: entry.words[0].text }] }
    expect(() => validateDiary({ ...recorded, entries: { [date]: duplicated } })).toThrow()
  })
})

test('월 이동은 윤년과 달의 경계를 지키고 빈 기록을 제외한다', () => {
  expect(monthDays('0004-02').at(-1)).toBe('0004-02-29')
  expect(monthDays('1900-02')).toHaveLength(28)
  expect(monthDays('2000-02')).toHaveLength(29)
  expect(monthDays('2026-04')).toHaveLength(30)
  expect(monthDays('9998-12').at(-1)).toBe('9998-12-31')
  const entries = addWords(emptyDiary(), '2024-02-27', ['산책']).entries
  entries['2024-02-29'] = { date: '2024-02-29', words: [], updatedAt: 0 }
  expect(recordedMonthDate('2024-02', entries)).toBe('2024-02-27')
  expect(recordedMonthDate('2024-03', entries)).toBe('2024-03-01')
})
