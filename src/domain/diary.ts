import { isDateKey, isMonthKey, monthDays, monthKey, selectMonthDate } from './dates'
import { ENTRY_LIMIT, TEXT_LIMIT, WORD_LIMIT } from './limits'
import type { DiaryData, Entry, Goal, Word } from './types'

export function emptyDiary(): DiaryData {
  return { version: 1, entries: {}, goals: {}, books: {}, settings: { theme: 'system' } }
}

export function normalizeWord(text: string): string {
  return text.trim().normalize('NFC')
}

function hasValidText(text: string): boolean {
  return text.length > 0 && text.length <= TEXT_LIMIT
}

export function putEntry(data: DiaryData, entry: Entry, now: number): DiaryData {
  return { ...data, entries: { ...data.entries, [entry.date]: { ...entry, updatedAt: now } } }
}

function putGoal(data: DiaryData, goal: Goal, now: number): DiaryData {
  return { ...data, goals: { ...data.goals, [goal.month]: { ...goal, updatedAt: now } } }
}

export function getRepresentative(entry: Entry | undefined): Word | undefined {
  return entry?.words.find((word) => word.id === entry.pinnedId) ?? entry?.words[0]
}

export function addWords(
  data: DiaryData,
  date: string,
  texts: readonly string[],
  now = Date.now(),
  bullet?: Word['bullet'],
): DiaryData {
  if (!isDateKey(date)) return data
  const previous = data.entries[date]
  if (!previous && Object.keys(data.entries).length >= ENTRY_LIMIT) return data
  const words = [...(previous?.words ?? [])]
  const used = new Set(words.map((word) => word.text))
  for (const text of texts) {
    if (words.length >= WORD_LIMIT) break
    const word = normalizeWord(text)
    if (!hasValidText(word) || used.has(word)) continue
    const item: Word = { id: crypto.randomUUID(), text: word }
    if (bullet !== undefined) item.bullet = bullet
    words.push(item)
    used.add(word)
  }
  if (words.length === (previous?.words.length ?? 0)) return data
  const entry = previous ?? { date, updatedAt: now }
  return putEntry(data, { ...entry, words }, now)
}

export function editWord(
  data: DiaryData,
  date: string,
  wordId: string,
  value: string,
  now = Date.now(),
): DiaryData {
  const entry = data.entries[date]
  const text = normalizeWord(value)
  if (!entry || !hasValidText(text) || entry.words.some((word) => word.text === text)) return data
  if (!entry.words.some((word) => word.id === wordId)) return data
  const words = entry.words.map((word) => (word.id === wordId ? { ...word, text } : word))
  return putEntry(data, { ...entry, words }, now)
}

export function removeWord(data: DiaryData, date: string, wordId: string, now = Date.now()): DiaryData {
  const entry = data.entries[date]
  if (!entry?.words.some((word) => word.id === wordId)) return data
  const words = entry.words.filter((word) => word.id !== wordId)
  if (words.length === 0) {
    const entries = { ...data.entries }
    delete entries[date]
    return { ...data, entries }
  }
  const next = { ...entry, words }
  if (next.pinnedId === wordId) delete next.pinnedId
  if (next.goalLink?.wordId === wordId) delete next.goalLink
  return putEntry(data, next, now)
}

export function setRepresentative(
  data: DiaryData,
  date: string,
  wordId: string,
  now = Date.now(),
): DiaryData {
  const entry = data.entries[date]
  if (!entry || entry.pinnedId === wordId || !entry.words.some((word) => word.id === wordId)) return data
  return putEntry(data, { ...entry, pinnedId: wordId }, now)
}

export function setGoal(
  data: DiaryData,
  month: string,
  fields: Pick<Goal, 'value' | 'title' | 'action'>,
  now = Date.now(),
): DiaryData {
  const value = normalizeWord(fields.value)
  const title = normalizeWord(fields.title)
  const action = normalizeWord(fields.action)
  if (!isMonthKey(month) || ![value, title, action].every(hasValidText)) return data
  const previous = data.goals[month]
  if (previous?.value === value && previous.title === title && previous.action === action) return data
  return putGoal(
    data,
    {
      id: previous?.id ?? crypto.randomUUID(),
      month,
      value,
      title,
      action,
      completed: previous?.completed ?? false,
      updatedAt: now,
    },
    now,
  )
}

export function setGoalStatus(
  data: DiaryData,
  month: string,
  completed: boolean,
  now = Date.now(),
): DiaryData {
  const goal = data.goals[month]
  if (!goal || goal.completed === completed) return data
  return putGoal(data, { ...goal, completed }, now)
}

export function removeGoal(data: DiaryData, month: string, now = Date.now()): DiaryData {
  const goal = data.goals[month]
  if (!goal) return data
  const goals = { ...data.goals }
  delete goals[month]
  const entries = { ...data.entries }
  for (const [date, entry] of Object.entries(entries)) {
    if (entry.goalLink?.goalId !== goal.id) continue
    entries[date] = { ...entry, updatedAt: now }
    delete entries[date].goalLink
  }
  return { ...data, goals, entries }
}

export function setWeeklyPlan(data: DiaryData, month: string, action: string, now = Date.now()): DiaryData {
  const goal = data.goals[month]
  return goal ? setGoal(data, month, { ...goal, action }, now) : data
}

export function linkPractice(data: DiaryData, date: string, wordId: string, now = Date.now()): DiaryData {
  const entry = data.entries[date]
  const goal = data.goals[monthKey(date)]
  if (!entry || !goal || !entry.words.some((word) => word.id === wordId)) return data
  if (entry.goalLink?.goalId === goal.id && entry.goalLink.wordId === wordId) return data
  return putEntry(data, { ...entry, goalLink: { goalId: goal.id, wordId } }, now)
}

export function recordPractice(data: DiaryData, date: string, text?: string, now = Date.now()): DiaryData {
  const goal = data.goals[monthKey(date)]
  if (!goal || data.entries[date]?.goalLink?.goalId === goal.id) return data
  const wordText = normalizeWord(text ?? goal.action)
  const next = addWords(data, date, [wordText], now)
  const word = next.entries[date]?.words.find((item) => item.text === wordText)
  return word ? linkPractice(next, date, word.id, now) : next
}

export function unlinkPractice(data: DiaryData, date: string, now = Date.now()): DiaryData {
  const entry = data.entries[date]
  if (!entry?.goalLink) return data
  const next = { ...entry }
  delete next.goalLink
  return putEntry(data, next, now)
}

export function recordedMonthDate(month: string, entries: DiaryData['entries']) {
  return selectMonthDate(
    month,
    monthDays(month).filter((day) => entries[day]?.words.length),
  )
}

export function findWordDates(data: DiaryData, text: string): string[] {
  const word = normalizeWord(text)
  return Object.keys(data.entries)
    .filter((date) => data.entries[date].words.some((item) => item.text === word))
    .sort()
    .reverse()
}
