import { setBullet, toggleImportant, toggleTask } from './bullets'
import { isDateKey, isMonthKey, monthDays, monthKey, parseDateKey } from './dates'
import { editWord, normalizeWord, putEntry, removeWord } from './diary'
import { ENTRY_LIMIT, TEXT_LIMIT, WORD_LIMIT } from './limits'
import type { DiaryData, MonthBook, Word } from './types'

interface MonthPlan {
  word: Word
  day?: string
}

function monthBook(data: DiaryData, month: string): MonthBook {
  return data.books[month] ?? { month, plans: [], habits: [], reflections: {} }
}

function putBook(data: DiaryData, book: MonthBook): DiaryData {
  if (!data.books[book.month] && Object.keys(data.books).length >= ENTRY_LIMIT) return data
  return { ...data, books: { ...data.books, [book.month]: book } }
}

function validText(text: string): boolean {
  return text.length > 0 && text.length <= TEXT_LIMIT
}

// A plan can be attached to a day outside its own month in older backups.
// Index by planMonth once per immutable entries snapshot, not by the date prefix.
type AssignedPlan = Required<MonthPlan>
const assignedByEntries = new WeakMap<DiaryData['entries'], Map<string, AssignedPlan[]>>()
function assignedPlans(entries: DiaryData['entries']) {
  const cached = assignedByEntries.get(entries)
  if (cached) return cached
  const groups = new Map<string, AssignedPlan[]>()
  for (const day in entries) {
    for (const word of entries[day].words) {
      if (!word.planMonth) continue
      let group = groups.get(word.planMonth)
      if (!group) {
        group = []
        groups.set(word.planMonth, group)
      }
      group.push({ word, day })
    }
  }
  for (const group of groups.values()) group.sort((left, right) => left.day.localeCompare(right.day))
  assignedByEntries.set(entries, groups)
  return groups
}

export function monthPlans(data: DiaryData, month: string): MonthPlan[] {
  const assigned = assignedPlans(data.entries).get(month) ?? []
  const unassigned = (data.books[month]?.plans ?? []).map((word) => ({ word }))
  return [...unassigned, ...assigned]
}

export function futurePlans(data: DiaryData, months: string[], today: string) {
  const groups = new Map<string, MonthPlan[]>()
  for (const month of months) {
    const plans: MonthPlan[] = (data.books[month]?.plans ?? []).map((word) => ({ word }))
    for (const day of monthDays(month)) {
      const entry = data.entries[day]
      if (!entry) continue
      for (const word of entry.words) {
        if (word.planMonth === month || (day > today && (word.bullet === 'task' || word.bullet === 'event')))
          plans.push({ word, day })
      }
    }
    groups.set(month, plans)
  }
  return groups
}

function findPlan(data: DiaryData, month: string, id: string): MonthPlan | undefined {
  return monthPlans(data, month).find((plan) => plan.word.id === id)
}

function hasPlanText(data: DiaryData, month: string, text: string, exceptId?: string): boolean {
  return monthPlans(data, month).some(({ word }) => word.text === text && word.id !== exceptId)
}

function insertPlan(data: DiaryData, month: string, word: Word, exceptId?: string): DiaryData {
  const book = monthBook(data, month)
  if (book.plans.length >= WORD_LIMIT || hasPlanText(data, month, word.text, exceptId)) return data
  return putBook(data, { ...book, plans: [...book.plans, word] })
}

function insertPlannedDay(data: DiaryData, day: string, word: Word, now = Date.now()): DiaryData {
  const entry = data.entries[day]
  if (!entry && Object.keys(data.entries).length >= ENTRY_LIMIT) return data
  const base = entry ?? { date: day, words: [], updatedAt: now }
  if (
    base.words.length >= WORD_LIMIT ||
    base.words.some((item) => item.text === word.text || item.id === word.id)
  ) {
    return data
  }
  return putEntry(data, { ...base, words: [...base.words, word] }, now)
}

function updateUnassignedPlan(data: DiaryData, month: string, id: string, word?: Word): DiaryData {
  const book = monthBook(data, month)
  const plans = word
    ? book.plans.map((item) => (item.id === id ? word : item))
    : book.plans.filter((item) => item.id !== id)
  return putBook(data, { ...book, plans })
}

function taskCopy(word: Word): Word {
  const copy: Word = { ...word, id: crypto.randomUUID(), bullet: 'task' }
  delete copy.planMonth
  delete copy.scheduledFor
  return copy
}

export function addPlan(data: DiaryData, month: string, rawText: string, day?: string): DiaryData {
  const text = normalizeWord(rawText)
  if (!isMonthKey(month) || !validText(text)) return data
  const word: Word = { id: crypto.randomUUID(), text, bullet: 'task' }
  if (!day) return insertPlan(data, month, word)
  if (!isDateKey(day) || monthKey(day) !== month || hasPlanText(data, month, text)) return data
  return insertPlannedDay(data, day, { ...word, planMonth: month })
}

export function assignPlan(data: DiaryData, month: string, id: string, day: string): DiaryData {
  if (!isMonthKey(month) || !isDateKey(day) || monthKey(day) !== month) return data
  const plan = findPlan(data, month, id)
  if (!plan || plan.day === day || (plan.word.bullet !== 'task' && plan.word.bullet !== 'done')) return data
  const now = Date.now()
  const next = insertPlannedDay(data, day, { ...plan.word, planMonth: month }, now)
  if (next === data) return data
  return plan.day ? removeWord(next, plan.day, id, now) : updateUnassignedPlan(next, month, id)
}

export function togglePlanPriority(data: DiaryData, month: string, id: string): DiaryData {
  const plan = findPlan(data, month, id)
  if (!plan) return data
  if (plan.day) return toggleImportant(data, plan.day, id)
  const next = { ...plan.word }
  if (next.important) delete next.important
  else next.important = true
  return updateUnassignedPlan(data, month, id, next)
}

export function togglePlan(data: DiaryData, month: string, id: string): DiaryData {
  const plan = findPlan(data, month, id)
  if (!plan || (plan.word.bullet !== 'task' && plan.word.bullet !== 'done')) return data
  if (plan.day) return toggleTask(data, plan.day, id)
  const bullet = plan.word.bullet === 'task' ? 'done' : 'task'
  return updateUnassignedPlan(data, month, id, { ...plan.word, bullet })
}

export function editPlan(data: DiaryData, month: string, id: string, rawText: string): DiaryData {
  const plan = findPlan(data, month, id)
  const text = normalizeWord(rawText)
  if (!plan || plan.word.text === text || !validText(text) || hasPlanText(data, month, text, id)) return data
  if (plan.day) return editWord(data, plan.day, id, text)
  return updateUnassignedPlan(data, month, id, { ...plan.word, text })
}

export function removePlan(data: DiaryData, month: string, id: string): DiaryData {
  const plan = findPlan(data, month, id)
  if (!plan) return data
  if (plan.day) return removeWord(data, plan.day, id)
  return updateUnassignedPlan(data, month, id)
}

export function carryPlan(data: DiaryData, month: string, id: string, toMonth: string): DiaryData {
  if (!isMonthKey(month) || !isMonthKey(toMonth) || toMonth <= month) return data
  const plan = findPlan(data, month, id)
  if (plan?.word.bullet !== 'task' || plan.word.moves === Number.MAX_SAFE_INTEGER) return data
  const next = insertPlan(data, toMonth, { ...taskCopy(plan.word), moves: (plan.word.moves ?? 0) + 1 })
  if (next === data) return data
  if (plan.day) return setBullet(next, plan.day, id, 'migrated')
  return updateUnassignedPlan(next, month, id, { ...plan.word, bullet: 'migrated' })
}

export function scheduleTask(data: DiaryData, from: string, id: string, to: string): DiaryData {
  if (!isDateKey(from)) return data
  const day = isDateKey(to) ? to : undefined
  const month = day ? monthKey(day) : to
  if (!isMonthKey(month) || month < monthKey(from) || (day && day <= from)) return data
  const source = data.entries[from]
  const word = source?.words.find((item) => item.id === id)
  if (word?.bullet !== 'task') return data
  if (day && word.planMonth && hasPlanText(data, month, word.text, id)) return data
  const newTask = taskCopy(word)
  const now = Date.now()
  const next = day
    ? insertPlannedDay(data, day, { ...newTask, planMonth: month }, now)
    : insertPlan(data, month, newTask, id)
  if (next === data) return data
  const archive: Word = { ...word, bullet: 'scheduled', scheduledFor: to }
  if (archive.planMonth === month) delete archive.planMonth
  const words = source.words.map((item) => (item === word ? archive : item))
  return putEntry(next, { ...source, words }, now)
}

export function addHabit(data: DiaryData, month: string, rawText: string): DiaryData {
  const text = normalizeWord(rawText)
  if (!isMonthKey(month) || !validText(text)) return data
  const book = monthBook(data, month)
  if (book.habits.length >= WORD_LIMIT || book.habits.some((habit) => habit.text === text)) return data
  return putBook(data, { ...book, habits: [...book.habits, { id: crypto.randomUUID(), text, days: [] }] })
}

export function toggleHabit(data: DiaryData, month: string, id: string, day: string): DiaryData {
  if (!isMonthKey(month) || !isDateKey(day) || monthKey(day) !== month) return data
  const book = data.books[month]
  const habit = book?.habits.find((item) => item.id === id)
  if (!habit) return data
  const days = habit.days.includes(day)
    ? habit.days.filter((value) => value !== day)
    : [...habit.days, day].sort()
  const habits = book.habits.map((item) => (item === habit ? { ...item, days } : item))
  return putBook(data, { ...book, habits })
}

export function removeHabit(data: DiaryData, month: string, id: string): DiaryData {
  const book = data.books[month]
  if (!book?.habits.some((habit) => habit.id === id)) return data
  return putBook(data, { ...book, habits: book.habits.filter((habit) => habit.id !== id) })
}

export function setReflection(data: DiaryData, weekStart: string, rawText: string): DiaryData {
  if (!isDateKey(weekStart) || parseDateKey(weekStart).getDay() !== 0) return data
  const text = normalizeWord(rawText)
  if (text.length > TEXT_LIMIT) return data
  const book = monthBook(data, monthKey(weekStart))
  if ((book.reflections[weekStart] ?? '') === text) return data
  const reflections = { ...book.reflections }
  if (text) reflections[weekStart] = text
  else delete reflections[weekStart]
  return putBook(data, { ...book, reflections })
}
