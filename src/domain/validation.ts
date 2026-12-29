import { isDateKey, isMonthKey, monthKey, parseDateKey } from './dates'
import { normalizeWord } from './diary'
import { ENTRY_LIMIT, ID_LIMIT, TEXT_LIMIT, WORD_LIMIT } from './limits'
import {
  bulletKinds,
  topics,
  type DiaryData,
  type Entry,
  type Goal,
  type Habit,
  type MonthBook,
  type Word,
} from './types'

function invalid(field: string): never {
  throw new Error(`유효하지 않은 Worday 데이터예요. (${field})`)
}

function object(raw: unknown, field: string): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return invalid(field)
  const prototype: unknown = Object.getPrototypeOf(raw)
  if (prototype !== Object.prototype && prototype !== null) return invalid(field)
  return raw as Record<string, unknown>
}

function label(raw: unknown, field: string): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > TEXT_LIMIT || normalizeWord(raw) !== raw) {
    return invalid(field)
  }
  return raw
}

function id(raw: unknown, field: string): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > ID_LIMIT || raw.trim() !== raw) {
    return invalid(field)
  }
  return raw
}

function time(raw: unknown, field: string): number {
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 0 || raw > 8_640_000_000_000_000) {
    return invalid(field)
  }
  return raw
}

function validateGoal(raw: unknown, month: string): Goal {
  const goal = object(raw, '목표')
  if (!isMonthKey(month) || goal.month !== month) return invalid('목표의 월')
  if (typeof goal.completed !== 'boolean') return invalid('목표 상태')
  return {
    id: id(goal.id, '목표 ID'),
    month,
    value: label(goal.value, '소중한 단어'),
    title: label(goal.title, '이루고 싶은 일'),
    action: label(goal.action, '행동'),
    completed: goal.completed,
    updatedAt: time(goal.updatedAt, '목표 수정 시각'),
  }
}

function readWords(raw: unknown, daily = false): Word[] {
  if (!Array.isArray(raw) || raw.length > WORD_LIMIT) return invalid('단어 목록')
  const ids = new Set<string>()
  const texts = new Set<string>()
  return Array.from(raw, (item) => {
    const word = object(item, '단어')
    const wordId = id(word.id, '단어 ID')
    const text = label(word.text, '단어 표현')
    if (ids.has(wordId) || texts.has(text)) return invalid('중복된 단어')
    ids.add(wordId)
    texts.add(text)
    const bullet = bulletKinds.find((kind) => kind === word.bullet)
    if (word.bullet !== undefined && bullet === undefined) return invalid('기록 종류')
    if (word.important !== undefined && typeof word.important !== 'boolean') return invalid('중요 표시')
    if (word.inspired !== undefined && typeof word.inspired !== 'boolean') return invalid('영감 표시')
    const result: Word = { id: wordId, text }
    if (bullet) result.bullet = bullet
    if (bullet === 'oracle' || word.reading !== undefined) {
      if (!daily || bullet !== 'oracle' || word.planMonth !== undefined) return invalid('주역 기록')
      const reading = object(word.reading, '주역')
      const topic = topics.find((t) => t === reading.topic)
      if (!topic || !Array.isArray(reading.lines) || reading.lines.length !== 6) return invalid('점괘')
      const lines = Array.from(reading.lines, (n) => {
        if (typeof n !== 'number' || ![6, 7, 8, 9].includes(n)) return invalid('효')
        return n
      })
      result.reading = { question: label(reading.question, '질문'), topic, lines }
      if (reading.note !== undefined) result.reading.note = label(reading.note, '나의 생각')
    }
    if (word.important) result.important = true
    if (word.inspired !== undefined) result.inspired = word.inspired
    if (word.moves !== undefined) {
      if (typeof word.moves !== 'number' || !Number.isSafeInteger(word.moves) || word.moves < 0) {
        return invalid('이월 횟수')
      }
      result.moves = word.moves
    }
    if (word.planMonth !== undefined) {
      if (!isMonthKey(word.planMonth)) return invalid('계획의 월')
      result.planMonth = word.planMonth
    }
    if (bullet === 'scheduled' || word.scheduledFor !== undefined) {
      if (bullet !== 'scheduled' || (!isDateKey(word.scheduledFor) && !isMonthKey(word.scheduledFor))) {
        return invalid('예정 날짜')
      }
      result.scheduledFor = word.scheduledFor
    }
    return result
  })
}

function readHabits(raw: unknown, month: string): Habit[] {
  if (!Array.isArray(raw) || raw.length > WORD_LIMIT) return invalid('습관 목록')
  const ids = new Set<string>()
  const texts = new Set<string>()
  return Array.from(raw, (item) => {
    const habit = object(item, '습관')
    const habitId = id(habit.id, '습관 ID')
    const text = label(habit.text, '습관 이름')
    if (ids.has(habitId) || texts.has(text)) return invalid('중복된 습관')
    ids.add(habitId)
    texts.add(text)
    const dates = new Set<string>()
    if (!Array.isArray(habit.days) || habit.days.length > 31) return invalid('습관 날짜')
    for (const day of habit.days) {
      if (!isDateKey(day) || monthKey(day) !== month || dates.has(day)) return invalid('습관 날짜')
      dates.add(day)
    }
    return { id: habitId, text, days: [...dates].sort() }
  })
}

function readBook(raw: unknown, month: string): MonthBook {
  const book = object(raw, '계획 노트')
  if (!isMonthKey(month) || book.month !== month) return invalid('계획 노트의 월')
  const reflections: MonthBook['reflections'] = {}
  for (const [day, text] of Object.entries(object(book.reflections, '주간 회고'))) {
    if (!isDateKey(day) || monthKey(day) !== month || parseDateKey(day).getDay() !== 0) {
      return invalid('주간 회고 날짜')
    }
    reflections[day] = label(text, '주간 회고 내용')
  }
  return { month, plans: readWords(book.plans), habits: readHabits(book.habits, month), reflections }
}

function validateEntry(raw: unknown, date: string, goal: Goal | undefined): Entry {
  const incoming = object(raw, '일기')
  if (!isDateKey(date) || incoming.date !== date) return invalid('일기 날짜')
  const words = readWords(incoming.words, true)
  const entry: Entry = { date, words, updatedAt: time(incoming.updatedAt, '일기 수정 시각') }
  if (incoming.pinnedId !== undefined) {
    const pinnedId = id(incoming.pinnedId, '대표 단어 ID')
    if (!words.some((word) => word.id === pinnedId)) return invalid('대표 단어 연결')
    entry.pinnedId = pinnedId
  }
  if (incoming.goalLink !== undefined) {
    const link = object(incoming.goalLink, '실천 연결')
    const goalId = id(link.goalId, '실천 목표 ID')
    const wordId = id(link.wordId, '실천 단어 ID')
    if (goal?.id !== goalId || !words.some((word) => word.id === wordId)) return invalid('실천 연결')
    entry.goalLink = { goalId, wordId }
  }
  return entry
}

function readSettings(raw: unknown): DiaryData['settings'] {
  const settings = object(raw, '설정')
  const { theme, writingSound } = settings
  if (
    (writingSound !== undefined &&
      writingSound !== 'off' &&
      writingSound !== 'pencil' &&
      writingSound !== 'fountain') ||
    (theme !== 'light' && theme !== 'dark' && theme !== 'system')
  ) {
    return invalid('설정 값')
  }

  return { theme, ...(writingSound === undefined ? {} : { writingSound }) }
}

export function validateDiary(raw: unknown): DiaryData {
  const diary = object(raw, '파일')
  if (diary.version !== 1) return invalid('데이터 버전')
  const settings = readSettings(diary.settings)
  const goals: DiaryData['goals'] = {}
  const goalIds = new Set<string>()
  const goalRows = Object.entries(object(diary.goals, '목표 목록'))
  if (goalRows.length > ENTRY_LIMIT) return invalid('목표 수')
  for (const [month, rawGoal] of goalRows) {
    const goal = validateGoal(rawGoal, month)
    if (goalIds.has(goal.id)) return invalid('중복된 목표 ID')
    goalIds.add(goal.id)
    goals[month] = goal
  }

  const entries: DiaryData['entries'] = {}
  const entryRows = Object.entries(object(diary.entries, '일기 목록'))
  if (entryRows.length > ENTRY_LIMIT) return invalid('일기 수')
  for (const [date, rawEntry] of entryRows) {
    const entry = validateEntry(rawEntry, date, goals[monthKey(date)])
    if (entry.words.length) entries[date] = entry
  }
  const books: DiaryData['books'] = {}
  const bookRows = Object.entries(object(diary.books === undefined ? {} : diary.books, '계획 노트 목록'))
  if (bookRows.length > ENTRY_LIMIT) return invalid('계획 노트 수')
  const planIds = new Map<string, Set<string>>()
  for (const [month, rawBook] of bookRows) {
    const book = readBook(rawBook, month)
    books[month] = book
    planIds.set(month, new Set(book.plans.map((plan) => plan.id)))
  }
  for (const entry of Object.values(entries)) {
    for (const word of entry.words) {
      if (!word.planMonth) continue
      const ids = planIds.get(word.planMonth) ?? new Set<string>()
      if (ids.has(word.id)) return invalid('중복된 월 계획 ID')
      ids.add(word.id)
      planIds.set(word.planMonth, ids)
    }
  }
  return {
    version: 1,
    entries,
    books,
    goals,
    settings,
  }
}

// Local edits share immutable rows with a verified snapshot. New plan IDs can
// collide across dates, and a goal change can invalidate links on other days.
// Recheck the entire diary for those cases, imports and concurrent merges.
export function validateUpdate(previous: DiaryData, next: DiaryData) {
  if (next.version !== 1 || next.goals !== previous.goals) {
    validateDiary(next)
    return
  }
  if (next.settings !== previous.settings) readSettings(next.settings)
  if (next.entries !== previous.entries) {
    const days = Object.keys(object(next.entries, '일기 목록'))
    if (days.length > ENTRY_LIMIT) invalid('일기 수')
    for (const day of days) {
      const before = previous.entries[day]
      if (before === next.entries[day] && before) continue
      const entry = validateEntry(next.entries[day], day, next.goals[monthKey(day)])
      if (
        entry.words.some(
          (w) =>
            w.planMonth && !before?.words.some((old) => old.id === w.id && old.planMonth === w.planMonth),
        )
      ) {
        validateDiary(next)
        return
      }
    }
  }
  if (next.books !== previous.books) {
    const months = Object.keys(object(next.books, '계획 노트 목록'))
    if (months.length > ENTRY_LIMIT) invalid('계획 노트 수')
    for (const month of months) {
      const before = previous.books[month]
      if (before === next.books[month] && before) continue
      const book = readBook(next.books[month], month)
      if (book.plans.some((w) => !before?.plans.some((old) => old.id === w.id))) {
        validateDiary(next)
        return
      }
    }
  }
}
