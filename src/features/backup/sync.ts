import { emptyDiary } from '../../domain/diary'
import type { DiaryData } from '../../domain/types'
import { backupName, type Cloud, type Provider, type SyncFile } from './cloud'
import { decryptBackup, encryptBackup } from './crypto'
import { readBackup, serializeDiary } from './restore'
import { mergeSyncDiaries, type SyncChoice, type SyncMerge } from './syncMerge'

const historyError = '클라우드 동기화 기록을 읽지 못했어요. 파일과 연결을 확인해 주세요.'

function graph(files: SyncFile[]) {
  const nodes = new Map(files.map((file) => [file.revision, file]))
  const children = new Map<string, string[]>()
  const remainingParents = new Map<string, number>()
  const ordered: string[] = []
  for (const { revision, parents } of files) {
    if (parents.some((id) => !nodes.has(id))) throw new Error(historyError)
    for (const id of parents) {
      const list = children.get(id) ?? []
      list.push(revision)
      children.set(id, list)
    }
    remainingParents.set(revision, parents.length)
    if (!parents.length) ordered.push(revision)
  }
  for (const id of ordered) {
    for (const child of children.get(id) ?? []) {
      const remaining = remainingParents.get(child)! - 1
      remainingParents.set(child, remaining)
      if (!remaining) ordered.push(child)
    }
  }
  if (ordered.length !== files.length || nodes.size !== files.length) throw new Error(historyError)

  function ancestors(start: string) {
    const seen = new Set<string>()
    const pending = [start]
    while (pending.length) {
      const id = pending.pop()!
      if (seen.has(id)) continue
      seen.add(id)
      pending.push(...nodes.get(id)!.parents)
    }
    return seen
  }

  return { nodes, ordered, ancestors, heads: ordered.filter((id) => !children.has(id)).sort() }
}

interface Checkpoint {
  revision: string
  root: string
}

const checkpoints = new Map<Provider, Checkpoint>()
const checkpointKey = (provider: Provider) => 'worday.sync.' + provider

function checkpoint(provider: Provider): Checkpoint | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(checkpointKey(provider)) ?? 'null')
    return typeof saved?.revision === 'string' && typeof saved.root === 'string' ? saved : undefined
  } catch {
    return checkpoints.get(provider)
  }
}

function remember(provider: Provider, value: Checkpoint) {
  checkpoints.set(provider, value)
  try {
    localStorage.setItem(checkpointKey(provider), JSON.stringify(value))
  } catch {
    // Keep the checkpoint for the current page if storage is unavailable.
  }
}

export function clearSyncCheckpoints() {
  checkpoints.clear()
  for (const provider of ['google', 'dropbox'] as const) {
    try {
      localStorage.removeItem(checkpointKey(provider))
    } catch {
      // Storage is optional.
    }
  }
}

export const localClearKey = 'worday.cloud.localClear'

export function localClearMarker() {
  try {
    return localStorage.getItem(localClearKey)
  } catch {
    return null
  }
}

export function markLocalClear() {
  try {
    localStorage.setItem(localClearKey, crypto.randomUUID())
  } catch {
    // This tab still stops its connection before clearing the diary.
  }
}

export interface SyncConflict {
  key: string
  local?: DiaryData
  merge: SyncMerge
}

export interface SyncResolution {
  conflict: SyncConflict
  choice: SyncChoice
}

interface SyncRun {
  local: DiaryData
  active: () => boolean
  current: () => DiaryData | undefined
  apply: (next: DiaryData, expected: DiaryData) => Promise<void>
  resolution?: SyncResolution
}

type SyncResult = 'done' | 'retry' | SyncConflict

export class SyncClient {
  private readonly cache = new Map<string, DiaryData>()
  private latest?: string

  constructor(
    readonly cloud: Cloud,
    private readonly password: string,
  ) {}

  private cacheData(name: string, data: DiaryData) {
    this.cache.set(name, data)
    if (this.cache.size > 6) this.cache.delete(this.cache.keys().next().value!)
  }

  private async read(file: SyncFile) {
    const cached = this.cache.get(file.name)
    if (cached) return cached
    const plain = await decryptBackup(await this.cloud.download(file.id), this.password)
    const { name, diary } = JSON.parse(plain)
    if (name !== file.name || typeof diary !== 'string') throw new Error(historyError)
    const data = readBackup(diary)
    this.cacheData(name, data)
    return data
  }

  private async write(
    data: DiaryData,
    parents: string[],
    active: () => boolean,
  ): Promise<SyncFile | undefined> {
    const revision = crypto.randomUUID()
    const name = ['worday-sync-' + revision, ...parents, 'json'].join('.')
    const diary = serializeDiary(data)
    const encrypted = await encryptBackup(JSON.stringify({ name, diary }), this.password)
    if (!active()) return
    const id = await this.cloud.upload(name, encrypted)
    this.cacheData(name, readBackup(diary))
    this.latest = revision
    return { id, name, revision, parents }
  }

  async run(options: SyncRun): Promise<SyncResult> {
    const files = await this.cloud.listSync()
    while (options.active()) {
      const result = await this.reconcile(graph(files), options)
      if (typeof result !== 'object' || 'merge' in result) return result
      // The provider confirmed this revision. Use it without waiting for its listing to catch up.
      files.push(result)
    }
    return 'retry'
  }

  private async reconcile(
    history: ReturnType<typeof graph>,
    { local, active, current, apply, resolution }: SyncRun,
  ): Promise<SyncResult | SyncFile> {
    const { nodes, heads } = history
    const provider = this.cloud.provider
    const saved = checkpoint(provider)
    // A newly uploaded file may take a moment to appear in a provider's listing.
    if (this.latest && !nodes.has(this.latest)) {
      throw new Error('클라우드가 새 동기화 파일을 반영하는 중이에요. 잠시 후 다시 시도해 주세요.')
    }
    if (saved && nodes.has(saved.root) && !nodes.has(saved.revision)) throw new Error(historyError)

    const [head, other] = heads
    if (!head) {
      const file = await this.write(local, [], () => active() && current() === local)
      if (file && active()) remember(provider, { revision: file.revision, root: file.revision })
      return file ? 'done' : 'retry'
    }

    const remote = await this.read(nodes.get(head)!)
    const lineage = history.ancestors(head)
    const root = history.ordered.find((id) => lineage.has(id))!
    if (other) {
      const second = await this.read(nodes.get(other)!)
      const otherLineage = history.ancestors(other)
      const common = history.ordered.filter((id) => lineage.has(id) && otherLineage.has(id))
      const newest = common.at(-1)
      const shared = newest ? history.ancestors(newest) : undefined
      const base = newest
        ? common.every((id) => shared!.has(id))
          ? await this.read(nodes.get(newest)!)
          : undefined
        : emptyDiary()
      const merge = mergeSyncDiaries(base, remote, second)
      const key = head + ':' + other
      const choice = resolution?.conflict.key === key ? resolution.choice : undefined
      const next = merge.resolve(choice)
      if (!next) return { key, merge }
      return (await this.write(next, [head, other], active)) ?? 'retry'
    }

    const original = serializeDiary(local)
    const incoming = serializeDiary(remote)
    let merged = local
    let resolvedLocal = false
    if (original !== incoming) {
      const base =
        saved && lineage.has(saved.revision) ? await this.read(nodes.get(saved.revision)!) : emptyDiary()
      const merge = mergeSyncDiaries(base, readBackup(original), remote)
      const key = head + ':local'
      const choice =
        resolution?.conflict.key === key && resolution.conflict.local === local
          ? resolution.choice
          : undefined
      const next = merge.resolve(choice)
      if (!next) return { key, merge, local }
      merged = next
      resolvedLocal = choice !== undefined
    }

    if (!active() || current() !== local) return 'retry'
    const result = serializeDiary(merged)
    if (result !== original && resolvedLocal) {
      // Preserve the device's unsynced original before applying the resolution.
      const archive = await encryptBackup(original, this.password)
      if (!active() || current() !== local) return 'retry'
      await this.cloud.upload(backupName(), archive)
      if (!active() || current() !== local) return 'retry'
    }
    if (result !== original) await apply(merged, local)
    if (!active()) return 'retry'
    remember(provider, { revision: head, root })
    if (result !== incoming) {
      const committed = current()
      if (!committed || serializeDiary(committed) !== result) return 'retry'
      const file = await this.write(merged, [head], () => active() && current() === committed)
      if (!file) return 'retry'
      if (active()) remember(provider, { revision: file.revision, root })
    }
    return 'done'
  }
}
