import { Dexie, liveQuery, type Table } from 'dexie'
import { isDateKey } from '../domain/dates'
import { emptyDiary } from '../domain/diary'
import {
  advance,
  emptyHistory,
  changedRows,
  recordRows,
  type RowChange,
  type Edit,
  type EditHistory,
  type HistoryAction,
} from '../domain/editHistory'
import type { DiaryData, Entry, Goal, MonthBook } from '../domain/types'
import { validateDiary, validateUpdate } from '../domain/validation'

interface DraftRow {
  date: string
  text: string
}

interface Metadata {
  key: 'diary'
  version: 1
  revision: number
  settings: DiaryData['settings']
  editIds?: string[]
  position?: number
}

export interface DiaryContents {
  data: DiaryData
  drafts: Record<string, string>
}

export interface DiarySnapshot extends DiaryContents {
  revision: number
  history: EditHistory
}

interface CommitOptions {
  overwrite?: boolean
  requireCurrent?: boolean
  action?: HistoryAction
  resetHistory?: boolean
}

export class DiaryConflictError extends Error {
  constructor() {
    super('다른 창에서 같은 기록이 바뀌었어요.')
    this.name = 'DiaryConflictError'
  }
}

class DiaryDatabase extends Dexie {
  entries!: Table<Entry, string>
  goals!: Table<Goal, string>
  books!: Table<MonthBook, string>
  drafts!: Table<DraftRow, string>
  metadata!: Table<Metadata, string>
  edits!: Table<Edit, string>

  constructor(name: string) {
    super(name)
    this.version(1).stores({ entries: 'date', goals: 'month', drafts: 'date', metadata: 'key' })
    this.version(2).stores({ edits: 'id' })
    this.version(3).stores({ books: 'month' })
  }
}

function emptySnapshot(): DiarySnapshot {
  return { data: emptyDiary(), drafts: {}, revision: 0, history: emptyHistory() }
}

function equal(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false
  if (Array.isArray(left) !== Array.isArray(right)) return false
  const leftObject = left as Record<string, unknown>
  const rightObject = right as Record<string, unknown>
  const keys = Object.keys(leftObject)
  return (
    keys.length === Object.keys(rightObject).length &&
    keys.every((key) => Object.hasOwn(rightObject, key) && equal(leftObject[key], rightObject[key]))
  )
}

function mergeValue<T>(before: T, after: T, current: T, overwrite: boolean): T {
  if (equal(before, after) || equal(after, current)) return current
  if (!overwrite && !equal(before, current)) throw new DiaryConflictError()
  return after
}

interface MergedRows<T> {
  values: Record<string, T>
  changes: RowChange<T>[]
}

function mergeRows<T>(
  before: Record<string, T>,
  after: Record<string, T>,
  current: Record<string, T>,
  overwrite: boolean,
): MergedRows<T> {
  const pending = changedRows(before, after)
  const changes: RowChange<T>[] = []
  for (const row of pending) {
    const { key } = row
    const stored = Object.hasOwn(current, key) ? current[key] : undefined
    const value = mergeValue(row.before, row.after, stored, overwrite)
    if (value !== stored) changes.push({ key, before: stored, after: value })
  }
  if (!changes.length) return { values: current, changes }
  if (before === current && changes.length === pending.length) return { values: after, changes }
  const values = { ...current }
  for (const { key, after: value } of changes) {
    if (value === undefined) delete values[key]
    else Object.defineProperty(values, key, { value, writable: true, configurable: true, enumerable: true })
  }
  return { values, changes }
}

async function writeRows<T, Row>(
  table: Table<Row, string>,
  rows: RowChange<T>[],
  toRow: (key: string, value: T) => Row,
): Promise<void> {
  if (!rows.length) return
  const removed: string[] = []
  const written: Row[] = []
  for (const { key, after } of rows) {
    if (after === undefined) removed.push(key)
    else written.push(toRow(key, after))
  }
  if (removed.length > 0) await table.bulkDelete(removed)
  if (written.length > 0) await table.bulkPut(written)
}

export class DiaryRepository {
  private readonly database: DiaryDatabase

  constructor(name = 'worday') {
    this.database = new DiaryDatabase(name)
  }

  private async readMetadata(): Promise<Metadata | undefined> {
    const metadata = await this.database.metadata.get('diary')
    if (
      metadata &&
      (metadata.version !== 1 || !Number.isSafeInteger(metadata.revision) || metadata.revision < 1)
    ) {
      throw new Error('저장된 데이터 버전을 불러올 수 없어요.')
    }
    return metadata
  }

  private async readSnapshot(metadata: Metadata | undefined): Promise<DiarySnapshot> {
    const { entries, goals, books, drafts } = this.database
    const [entryRows, goalRows, bookRows, draftRows, historyRows] = await Promise.all([
      entries.toArray(),
      goals.toArray(),
      books.toArray(),
      drafts.toArray(),
      this.database.edits.bulkGet(metadata?.editIds ?? []),
    ])
    if (!metadata) {
      if (entryRows.length + goalRows.length + bookRows.length + draftRows.length !== 0) {
        throw new Error('저장된 데이터 정보를 불러올 수 없어요.')
      }
      return emptySnapshot()
    }
    const data = validateDiary({
      version: metadata.version,
      entries: Object.fromEntries(entryRows.map((entry) => [entry.date, entry])),
      goals: Object.fromEntries(goalRows.map((goal) => [goal.month, goal])),
      books: Object.fromEntries(bookRows.map((book) => [book.month, book])),
      settings: metadata.settings,
    })
    const draftEntries = draftRows.map(({ date, text }) => {
      if (!isDateKey(date) || typeof text !== 'string' || text.length === 0) {
        throw new Error('저장된 초안을 불러올 수 없어요.')
      }
      return [date, text] as const
    })
    const position = metadata.position ?? 0
    const history =
      historyRows.every((row): row is Edit => !!row) &&
      Number.isInteger(position) &&
      position >= 0 &&
      position <= historyRows.length
        ? // Edits from schema version 2 contain no monthly book changes.
          { edits: historyRows.map((edit) => ({ ...edit, books: edit.books ?? [] })), position }
        : emptyHistory()
    return { data, drafts: Object.fromEntries(draftEntries), revision: metadata.revision, history }
  }

  load(): Promise<DiarySnapshot> {
    return this.database.transaction('r', this.database.tables, async () => {
      return this.readSnapshot(await this.readMetadata())
    })
  }

  observe(revisionChanged: (revision: number) => void, onError: (error: unknown) => void): () => void {
    const subscription = liveQuery(async () => (await this.readMetadata())?.revision ?? 0).subscribe({
      next: revisionChanged,
      error: onError,
    })
    return () => subscription.unsubscribe()
  }

  commit(
    baseline: DiarySnapshot,
    before: DiaryContents,
    after: DiaryContents,
    { overwrite = false, requireCurrent = false, action, resetHistory = false }: CommitOptions = {},
  ): Promise<DiarySnapshot> {
    if (before.data !== after.data) {
      if (resetHistory || before.data !== baseline.data) validateDiary(after.data)
      else validateUpdate(baseline.data, after.data)
    }
    return this.database.transaction('rw', this.database.tables, async () => {
      const metadata = await this.readMetadata()
      const revision = metadata?.revision ?? 0
      if (requireCurrent && revision !== baseline.revision) throw new DiaryConflictError()
      const current = revision === baseline.revision ? baseline : await this.readSnapshot(metadata)
      const entries = mergeRows(before.data.entries, after.data.entries, current.data.entries, overwrite)
      const goals = mergeRows(before.data.goals, after.data.goals, current.data.goals, overwrite)
      const books = mergeRows(before.data.books, after.data.books, current.data.books, overwrite)
      const drafts = mergeRows(before.drafts, after.drafts, current.drafts, overwrite)
      const settings = mergeValue(before.data.settings, after.data.settings, current.data.settings, overwrite)
      const rowsChanged = entries.changes.length + goals.changes.length + books.changes.length > 0
      const dataChanged = rowsChanged || settings !== current.data.settings
      if (!dataChanged && !drafts.changes.length && !resetHistory && !action) return current
      const data: DiaryData = !dataChanged
        ? current.data
        : entries.values === after.data.entries &&
            goals.values === after.data.goals &&
            books.values === after.data.books &&
            settings === after.data.settings
          ? after.data
          : { version: 1, entries: entries.values, goals: goals.values, books: books.values, settings }
      if (before.data !== current.data && rowsChanged) {
        try {
          validateDiary(data)
        } catch {
          throw new DiaryConflictError()
        }
      }
      // Merge concurrent writes before recording their actual before/after rows.
      // A stale undo must never move the cursor over another tab's edit.
      const step = action && action.type !== 'record' && !overwrite
      const operation = step
        ? action
        : recordRows(
            { entries: entries.changes, goals: goals.changes, books: books.changes },
            action?.type === 'record' ? action.edit.id : undefined,
          )
      const history = resetHistory ? emptyHistory() : advance(current.history, operation)
      if (step && history === current.history) throw new DiaryConflictError()
      const editIds = history.edits.map((edit) => edit.id)
      if (resetHistory) {
        await this.database.edits.clear()
      } else if (operation?.type === 'record') {
        const kept = new Set(editIds)
        await this.database.edits.bulkDelete(
          current.history.edits.map((edit) => edit.id).filter((id) => !kept.has(id)),
        )
        await this.database.edits.put(operation.edit)
      }
      await Promise.all([
        writeRows(this.database.entries, entries.changes, (_, entry) => entry),
        writeRows(this.database.goals, goals.changes, (_, goal) => goal),
        writeRows(this.database.books, books.changes, (_, book) => book),
        writeRows(this.database.drafts, drafts.changes, (date, text) => ({ date, text })),
        this.database.metadata.put({
          key: 'diary',
          version: 1,
          revision: revision + 1,
          settings,
          editIds,
          position: history.position,
        }),
      ])
      return { data, drafts: drafts.values, revision: revision + 1, history }
    })
  }

  close(): void {
    this.database.close()
  }
}
