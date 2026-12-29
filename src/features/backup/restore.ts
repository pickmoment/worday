import type { DiaryData, Entry, Goal, MonthBook, Word } from '../../domain/types'
import { validateDiary } from '../../domain/validation'

function sorted<T>(records: Record<string, T>): Record<string, T> {
  return Object.fromEntries(
    Object.keys(records)
      .sort()
      .map((key) => [key, records[key]] as const),
  )
}

// IndexedDB returns rows in key order, while newly edited rows may have been inserted in any order.
export function serializeDiary(data: DiaryData, pretty = false) {
  const valid = validateDiary(data)
  const books = sorted(valid.books)
  for (const [month, book] of Object.entries(books)) {
    books[month] = { ...book, reflections: sorted(book.reflections) }
  }
  return JSON.stringify(
    {
      ...valid,
      entries: sorted(valid.entries),
      goals: sorted(valid.goals),
      books,
    },
    null,
    pretty ? 2 : undefined,
  )
}

export function readBackup(text: string) {
  try {
    return validateDiary(JSON.parse(text))
  } catch {
    throw new Error(
      'Worday 백업 형식, 날짜, 월간 노트 또는 목표 연결이 올바르지 않아요. 파일을 확인해 주세요.',
    )
  }
}

function sameGoal(a: Goal, b: Goal) {
  return a.value === b.value && a.title === b.title && a.action === b.action && a.completed === b.completed
}

function sameWord(a: Word, b: Word) {
  return (
    a.text === b.text &&
    a.bullet === b.bullet &&
    !!a.important === !!b.important &&
    !!a.inspired === !!b.inspired &&
    (a.moves ?? 0) === (b.moves ?? 0) &&
    a.planMonth === b.planMonth &&
    a.scheduledFor === b.scheduledFor &&
    a.reading?.question === b.reading?.question &&
    a.reading?.topic === b.reading?.topic &&
    (!a.reading || a.reading.lines.every((line, index) => line === b.reading?.lines[index])) &&
    a.reading?.note === b.reading?.note
  )
}

function sameBook(a: MonthBook, b: MonthBook) {
  return (
    a.plans.length === b.plans.length &&
    a.plans.every((plan, i) => sameWord(plan, b.plans[i])) &&
    a.habits.length === b.habits.length &&
    a.habits.every((habit, i) => {
      const other = b.habits[i]
      return (
        habit.text === other.text &&
        habit.days.length === other.days.length &&
        habit.days.every((day) => other.days.includes(day))
      )
    }) &&
    Object.keys(a.reflections).length === Object.keys(b.reflections).length &&
    Object.entries(a.reflections).every(([date, text]) => b.reflections[date] === text)
  )
}

function sameEntry(a: Entry, b: Entry) {
  return (
    a.words.length === b.words.length &&
    a.words.every((word, i) => {
      const other = b.words[i]
      return (
        sameWord(word, other) &&
        (word.id === a.pinnedId) === (other.id === b.pinnedId) &&
        (word.id === a.goalLink?.wordId) === (other.id === b.goalLink?.wordId)
      )
    })
  )
}

function compare<T>(local: Record<string, T>, backup: Record<string, T>, same: (a: T, b: T) => boolean) {
  const additions: string[] = []
  const conflicts: string[] = []
  let duplicates = 0
  for (const key of Object.keys(backup).sort().reverse()) {
    if (!local[key]) additions.push(key)
    else if (same(local[key], backup[key])) duplicates++
    else conflicts.push(key)
  }
  return { additions, conflicts, duplicates }
}

export function compareDiaries(local: DiaryData, backup: DiaryData) {
  return {
    books: compare(local.books, backup.books, sameBook),
    goals: compare(local.goals, backup.goals, sameGoal),
    entries: compare(local.entries, backup.entries, (a, b) => {
      if (!sameEntry(a, b)) return false
      if (a.goalLink?.goalId === b.goalLink?.goalId) return true
      const month = a.date.slice(0, 7)
      return sameGoal(local.goals[month], backup.goals[month])
    }),
    settings:
      local.settings.theme !== backup.settings.theme ||
      (local.settings.writingSound ?? 'pencil') !== (backup.settings.writingSound ?? 'pencil'),
  }
}

// A month may have both a book and a goal. Each must be selected independently.
export function bookKey(month: string) {
  return 'book:' + month
}

export interface PlanLocation {
  word: Word
  page: Entry | MonthBook
}

// A plan keeps its ID when it moves between a monthly list and a dated entry.
// Even two valid backups can therefore put the same plan in two different rows.
function findPlanConflicts(local: DiaryData, books: DiaryData['books'], entries: DiaryData['entries']) {
  const device = new Map<string, PlanLocation>()
  const incoming = new Map<string, PlanLocation>()
  for (const book of Object.values(books)) {
    const target = local.books[book.month] === book ? device : incoming
    for (const word of book.plans) target.set('plan:' + book.month + ':' + word.id, { word, page: book })
  }
  for (const entry of Object.values(entries)) {
    const target = local.entries[entry.date] === entry ? device : incoming
    for (const word of entry.words) {
      if (word.planMonth) target.set('plan:' + word.planMonth + ':' + word.id, { word, page: entry })
    }
  }
  const conflicts = []
  for (const [key, backup] of incoming) {
    const current = device.get(key)
    if (current) conflicts.push({ key, current, backup })
  }
  return conflicts
}

export function planRestore(local: DiaryData, backup: DiaryData, selected: Set<string>) {
  const goals = { ...local.goals }
  const entries = { ...local.entries }
  const books = { ...local.books }
  const detached: string[] = []
  for (const [month, book] of Object.entries(backup.books)) {
    if (!books[month] || selected.has(bookKey(month))) books[month] = book
  }
  for (const [month, goal] of Object.entries(backup.goals)) {
    if (!goals[month] || selected.has(month)) goals[month] = goal
  }
  for (const [date, entry] of Object.entries(backup.entries)) {
    if (!entries[date] || selected.has(date)) entries[date] = entry
  }

  const placements = findPlanConflicts(local, books, entries)
  const omitted = new Map<Entry | MonthBook, Set<string>>()
  for (const { key, current, backup } of placements) {
    const { page, word } = selected.has(key) ? current : backup
    const ids = omitted.get(page) ?? new Set<string>()
    omitted.set(page, ids.add(word.id))
  }
  for (const [page, ids] of omitted) {
    if (!('plans' in page)) continue
    const plans = page.plans.filter((plan) => !ids.has(plan.id))
    if (
      !plans.length &&
      !page.habits.length &&
      !Object.keys(page.reflections).length &&
      !local.books[page.month]
    ) {
      delete books[page.month]
    } else books[page.month] = { ...page, plans }
  }

  for (const [date, entry] of Object.entries(entries)) {
    const ids = omitted.get(entry)
    if (ids) {
      const words = entry.words.filter((word) => !ids.has(word.id))
      if (!words.length) {
        delete entries[date]
        continue
      }
      const kept = { ...entry, words }
      if (!words.some((word) => word.id === kept.pinnedId)) delete kept.pinnedId
      if (!words.some((word) => word.id === kept.goalLink?.wordId)) delete kept.goalLink
      entries[date] = kept
    }
    // A practice belongs to its original goal. Never silently move it to a different one.
    const kept = entries[date]
    if (!kept.goalLink) continue
    const month = date.slice(0, 7)
    const goal = goals[month]
    if (kept.goalLink.goalId === goal.id) continue
    const original = entry === local.entries[date] ? local.goals[month] : backup.goals[month]
    if (sameGoal(original, goal)) {
      entries[date] = { ...kept, goalLink: { ...kept.goalLink, goalId: goal.id } }
    } else {
      entries[date] = { ...kept }
      delete entries[date].goalLink
      detached.push(date)
    }
  }
  const data: DiaryData = {
    version: 1,
    entries,
    goals,
    books,
    settings: selected.has('settings') ? backup.settings : local.settings,
  }
  return { data, detached, placements }
}
