import type { DiaryData, Entry, Goal, MonthBook } from '../../domain/types'
import { validateDiary } from '../../domain/validation'

export type Side = 'left' | 'right'
export type SyncRow = Entry | Goal | MonthBook | DiaryData['settings']
export interface SyncDifference {
  key: string
  title: string
  left?: SyncRow
  right?: SyncRow
}
export type SyncChoice = Side | ReadonlyMap<string, Side>
export interface SyncMerge {
  differences: SyncDifference[]
  conflicts: SyncDifference[]
  resolve: (choice?: SyncChoice) => DiaryData | undefined
}

export function mergeSyncDiaries(base: DiaryData | undefined, left: DiaryData, right: DiaryData): SyncMerge {
  const differences: SyncDifference[] = []
  const conflicts: SyncDifference[] = []

  function mergeRows<T extends SyncRow>(
    kind: keyof DiaryData,
    before: Record<string, T>,
    current: Record<string, T>,
    incoming: Record<string, T>,
    suffix = '',
  ) {
    const rows = [...new Set([...Object.keys(current), ...Object.keys(incoming)])].sort().map((key) => {
      const local = current[key]
      const remote = incoming[key]
      const rowKey = kind + ':' + key
      const l = JSON.stringify(local)
      const r = JSON.stringify(remote)
      if (l === r) return { key, value: remote }

      const difference = { key: rowKey, title: key + suffix, left: local, right: remote }
      differences.push(difference)
      if (base) {
        const original = JSON.stringify(before[key])
        if (l === original) return { key, value: remote }
        if (r === original) return { key, value: local }
      }
      conflicts.push(difference)
      return { key, local, remote, rowKey }
    })
    return (choice?: ReadonlyMap<string, Side>): Record<string, T> => {
      const merged: Record<string, T> = {}
      for (const row of rows) {
        const value = row.rowKey ? (choice?.get(row.rowKey) === 'left' ? row.local : row.remote) : row.value
        if (value !== undefined) merged[row.key] = value
      }
      return merged
    }
  }

  const entries = mergeRows('entries', base?.entries ?? {}, left.entries, right.entries)
  const books = mergeRows('books', base?.books ?? {}, left.books, right.books, ' 월간 노트')
  const goals = mergeRows('goals', base?.goals ?? {}, left.goals, right.goals, ' 목표')
  const settings = mergeRows(
    'settings',
    base ? { 설정: base.settings } : {},
    { 설정: left.settings },
    { 설정: right.settings },
  )

  return {
    differences,
    conflicts,
    resolve(choice) {
      if (choice === 'left') return left
      if (choice === 'right') return right
      if (conflicts.some(({ key }) => !choice?.has(key))) return undefined
      try {
        return validateDiary({
          version: 1,
          entries: entries(choice),
          books: books(choice),
          goals: goals(choice),
          settings: settings(choice).설정,
        })
      } catch {
        // Independently edited links and plan moves can make a combination invalid.
        return undefined
      }
    },
  }
}
