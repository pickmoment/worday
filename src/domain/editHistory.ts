import type { DiaryData, Entry, Goal, MonthBook } from './types'

const limit = 100
export type RowChange<T> = { key: string; before?: T; after?: T }
export type Edit = {
  id: string
  entries: RowChange<Entry>[]
  goals: RowChange<Goal>[]
  books: RowChange<MonthBook>[]
}
export type Direction = 'undo' | 'redo'
export type HistoryAction = { type: 'record'; edit: Edit } | { type: Direction; id: string }
export type EditHistory = { edits: Edit[]; position: number }

export function emptyHistory(): EditHistory {
  return { edits: [], position: 0 }
}

// Rows are immutable. Keep only changed dates and months, including both sides of a migration.
export function changedRows<T>(before: Record<string, T>, after: Record<string, T>) {
  const rows: RowChange<T>[] = []
  if (before === after) return rows
  for (const key of Object.keys(before)) {
    const value = Object.hasOwn(after, key) ? after[key] : undefined
    if (before[key] !== value) rows.push({ key, before: before[key], after: value })
  }
  for (const key of Object.keys(after)) {
    if (!Object.hasOwn(before, key)) rows.push({ key, before: undefined, after: after[key] })
  }
  return rows
}

export function recordEdit(before: DiaryData, after: DiaryData, id?: string): HistoryAction | undefined {
  if (before === after) return
  return recordRows(
    {
      entries: changedRows(before.entries, after.entries),
      goals: changedRows(before.goals, after.goals),
      books: changedRows(before.books, after.books),
    },
    id,
  )
}

export function recordRows(
  { entries, goals, books }: Omit<Edit, 'id'>,
  id?: string,
): HistoryAction | undefined {
  if (!entries.length && !goals.length && !books.length) return
  return { type: 'record', edit: { id: id ?? crypto.randomUUID(), entries, goals, books } }
}

export function nextEdit(history: EditHistory, direction: Direction): Edit | undefined {
  return history.edits[history.position - (direction === 'undo' ? 1 : 0)]
}

export function advance(history: EditHistory, action?: HistoryAction): EditHistory {
  if (!action) return history
  const { edits, position } = history
  if (action.type === 'record') {
    const kept = edits.slice(Math.max(0, position - limit + 1), position)
    kept.push(action.edit)
    return { edits: kept, position: kept.length }
  }
  if (nextEdit(history, action.type)?.id !== action.id) return history
  return { edits, position: position + (action.type === 'undo' ? -1 : 1) }
}

function applyRows<T>(source: Record<string, T>, rows: RowChange<T>[], direction: Direction) {
  if (!rows.length) return source
  const result = { ...source }
  for (const row of rows) {
    const value = direction === 'undo' ? row.before : row.after
    if (value === undefined) delete result[row.key]
    else result[row.key] = value
  }
  return result
}

export function applyEdit(data: DiaryData, edit: Edit, direction: Direction): DiaryData {
  return {
    ...data,
    entries: applyRows(data.entries, edit.entries, direction),
    goals: applyRows(data.goals, edit.goals, direction),
    books: applyRows(data.books, edit.books ?? [], direction),
  }
}
