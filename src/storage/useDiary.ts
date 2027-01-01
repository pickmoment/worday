import { useSyncExternalStore } from 'react'
import { isDateKey } from '../domain/dates'
import { emptyDiary } from '../domain/diary'
import {
  advance,
  applyEdit,
  emptyHistory,
  nextEdit,
  recordEdit,
  type Direction,
  type Edit,
  type EditHistory,
  type HistoryAction,
} from '../domain/editHistory'
import type { Change, DiaryData } from '../domain/types'
import { validateDiary } from '../domain/validation'
import {
  DiaryConflictError,
  DiaryRepository,
  type DiaryContents,
  type DiarySnapshot,
} from './diaryRepository'

interface DraftChange {
  date: string
  text: string
}

interface PendingChange {
  draftDate?: string
  before: DiaryContents
  after: DiaryContents
  action?: HistoryAction
}

interface DiaryState extends DiaryContents {
  history: EditHistory
  step: (direction: Direction) => Edit | undefined
  ready: boolean
  loading: boolean
  saving: boolean
  error: string | null
  conflict: boolean
  update: (change: Change, draft?: DraftChange) => void
  setDraft: (date: string, text: string) => void
  retry: (overwrite?: boolean) => void
  discardPending: () => void
  restore: (replacement: DiaryData | Change, expected?: DiaryData) => Promise<void>
  currentSyncData: () => DiaryData | undefined
  readSyncData: () => Promise<DiaryData | undefined>
  applySyncData: (next: DiaryData, expected: DiaryData) => Promise<void>
  clear: () => Promise<void>
}

const readError = '기기에 저장된 일기를 불러오지 못했어요.'
const writeError = '이 기기에 저장하지 못했어요.'

function writeDraft(drafts: DiaryContents['drafts'], { date, text }: DraftChange): DiaryContents['drafts'] {
  if (!isDateKey(date) || (drafts[date] ?? '') === text) return drafts
  const next = { ...drafts }
  if (text.length > 0) {
    next[date] = text
  } else {
    delete next[date]
  }
  return next
}

export class DiaryStore {
  private readonly listeners = new Set<() => void>()
  private readonly pending: PendingChange[] = []
  private state: DiaryState
  private persisted?: DiarySnapshot
  private processing?: Promise<void>
  private loading?: Promise<void>
  private stopObserving?: () => void
  private observedRevision = 0
  private paused = false
  private exclusive = false

  constructor(private readonly repository: DiaryRepository) {
    this.state = {
      ready: false,
      data: emptyDiary(),
      history: emptyHistory(),
      step: this.step,
      drafts: {},
      loading: true,
      saving: false,
      error: null,
      conflict: false,
      update: this.update,
      setDraft: this.setDraft,
      retry: this.retry,
      discardPending: this.discardPending,
      restore: this.restore,
      currentSyncData: this.currentSyncData,
      readSyncData: this.readSyncData,
      applySyncData: this.applySyncData,
      clear: this.clear,
    }
  }

  getSnapshot = (): DiaryState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    if (this.listeners.size === 1) {
      void this.refresh()
    }
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) {
        this.stopObserving?.()
        this.stopObserving = undefined
      }
    }
  }

  private publish(changes: Partial<DiaryState>): void {
    this.state = { ...this.state, ...changes }
    for (const listener of this.listeners) listener()
  }

  private watchChanges(): void {
    if (this.stopObserving || this.listeners.size === 0) return
    this.stopObserving = this.repository.observe(
      (revision) => {
        this.observedRevision = revision
        this.refreshIfChanged()
      },
      () => {
        this.stopObserving = undefined
      },
    )
  }

  private refreshIfChanged(): void {
    if (this.persisted && this.observedRevision > this.persisted.revision) void this.refresh()
  }

  private async read(): Promise<void> {
    try {
      const snapshot = await this.repository.load()
      if (this.exclusive || this.processing || this.pending.length > 0) return
      this.persisted = snapshot
      this.publish({
        data: snapshot.data,
        history: snapshot.history,
        drafts: snapshot.drafts,
        loading: false,
        ready: true,
        error: null,
        conflict: false,
      })
      this.watchChanges()
    } catch {
      this.publish({ loading: false, error: readError })
    }
  }

  private refresh(): Promise<void> | undefined {
    if (this.loading || this.processing || this.exclusive || this.pending.length > 0) return this.loading
    const observedBeforeRead = this.observedRevision
    this.loading = Promise.resolve()
      .then(() => this.read())
      .finally(() => {
        this.loading = undefined
        if (this.observedRevision !== observedBeforeRead) this.refreshIfChanged()
      })
    if (!this.persisted) this.publish({ loading: true, error: null })
    return this.loading
  }

  private step = (direction: Direction): Edit | undefined => {
    if (!this.persisted || this.exclusive || this.paused) return
    const edit = nextEdit(this.state.history, direction)
    if (!edit) return
    this.enqueue((data) => applyEdit(data, edit, direction), undefined, { type: direction, id: edit.id })
    return edit
  }

  private update = (change: Change, draft?: DraftChange): void => {
    this.enqueue(change, draft)
  }

  private enqueue(change: Change, draft?: DraftChange, step?: HistoryAction): void {
    if (!this.persisted) return
    const before = { data: this.state.data, drafts: this.state.drafts }
    const data = change(before.data)
    const drafts = draft ? writeDraft(before.drafts, draft) : before.drafts
    if (data === before.data && drafts === before.drafts) return
    const after = { data, drafts }
    const action = step ?? recordEdit(before.data, data)
    const draftDate = data === before.data ? draft?.date : undefined
    const tail = this.pending.at(-1)
    // Never change the write in flight, or cross a committed edit or date boundary.
    if (draftDate && tail && this.pending.length > 1 && tail.draftDate === draftDate) {
      tail.after = after
    } else this.pending.push({ before, after, action, draftDate })
    this.publish({ ...after, history: advance(this.state.history, action) })
    this.startSaving()
  }

  private setDraft = (date: string, text: string): void => {
    this.update((data) => data, { date, text })
  }

  private startSaving(overwrite = false): void {
    if (this.processing || this.exclusive || this.paused || !this.persisted || this.pending.length === 0)
      return
    const baseline = this.persisted
    this.processing = Promise.resolve()
      .then(() => this.drain(baseline, overwrite))
      .finally(() => {
        this.processing = undefined
        if (!this.paused) this.startSaving()
        this.refreshIfChanged()
      })
    this.publish({ saving: true, error: null, conflict: false })
  }

  private async drain(baseline: DiarySnapshot, overwrite: boolean): Promise<void> {
    let current = baseline
    let resolveConflict = overwrite
    try {
      while (this.pending.length > 0) {
        const { before, after, action } = this.pending[0]
        current = await this.repository.commit(current, before, after, { overwrite: resolveConflict, action })
        this.persisted = current
        this.pending.shift()
        resolveConflict = false
      }
      this.publish({ data: current.data, drafts: current.drafts, history: current.history, saving: false })
    } catch (error) {
      this.paused = true
      const conflict = error instanceof DiaryConflictError
      this.publish({ saving: false, error: conflict ? error.message : writeError, conflict })
    }
  }

  private retry = (overwrite = false): void => {
    if (this.processing || this.exclusive) return
    if (this.pending.length > 0) {
      this.paused = false
      this.startSaving(overwrite)
    } else {
      void this.refresh()
    }
  }

  private discardPending = (): void => {
    if (this.processing || this.exclusive) return
    this.pending.length = 0
    this.paused = false
    if (this.persisted) {
      this.publish({
        data: this.persisted.data,
        drafts: this.persisted.drafts,
        history: this.persisted.history,
        error: null,
        conflict: false,
      })
    }
    void this.refresh()
  }

  private async writeExclusively(
    change: (before: DiaryContents) => DiaryContents,
    expected?: DiaryData,
    resetHistory = true,
  ): Promise<void> {
    await this.processing
    if (this.exclusive || !this.persisted || this.paused || this.pending.length > 0) {
      throw new Error('저장 중인 일기를 확인한 뒤 다시 시도해 주세요.')
    }
    const before = this.persisted
    const staleRestore = '기록이 바뀌었어요. 최신 기록을 확인한 뒤 다시 시도해 주세요.'
    if (expected && expected !== before.data) throw new Error(staleRestore)
    const after = change(before)
    this.exclusive = true
    this.publish({ saving: true, error: null, conflict: false })
    let conflict = false
    try {
      const snapshot = await this.repository.commit(before, before, after, {
        requireCurrent: true,
        resetHistory,
      })
      this.persisted = snapshot
      if (this.pending.length === 0)
        this.publish({ data: snapshot.data, drafts: snapshot.drafts, history: snapshot.history })
    } catch (error) {
      if (error instanceof DiaryConflictError) {
        conflict = true
        throw new Error(staleRestore)
      }
      throw error
    } finally {
      this.exclusive = false
      this.publish({ saving: false })
      this.startSaving()
      if (conflict) void this.refresh()
      else this.refreshIfChanged()
    }
  }

  private restore = (replacement: DiaryData | Change, expected?: DiaryData): Promise<void> =>
    this.writeExclusively(
      (before) => ({
        data: validateDiary(typeof replacement === 'function' ? replacement(before.data) : replacement),
        drafts: before.drafts,
      }),
      expected,
    )

  private currentSyncData = () =>
    this.state.ready && !this.state.saving && !this.state.error ? this.state.data : undefined

  private readSyncData = async () => {
    const local = this.currentSyncData()
    if (!local) return
    const snapshot = await this.repository.load()
    if (snapshot.revision !== this.persisted?.revision) {
      await this.refresh()
      return
    }
    if (local === this.currentSyncData()) return local
  }

  private applySyncData = (data: DiaryData, expected: DiaryData) =>
    this.writeExclusively((before) => ({ data: validateDiary(data), drafts: before.drafts }), expected, false)

  private clear = (): Promise<void> => this.writeExclusively(() => ({ data: emptyDiary(), drafts: {} }))
}

const store = new DiaryStore(new DiaryRepository())

export function useDiary(): DiaryState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
