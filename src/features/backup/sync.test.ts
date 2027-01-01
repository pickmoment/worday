import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { emptyDiary } from '../../domain/diary'
import type { DiaryData } from '../../domain/types'
import { backupFiles, syncFiles, type Cloud, type Provider, type SyncFile } from './cloud'
import { decryptBackup } from './crypto'
import { readBackup } from './restore'
import { clearSyncCheckpoints, SyncClient, type SyncResolution } from './sync'

const password = 'worday test password'
const monday = '2026-12-28'
const tuesday = '2026-12-29'
const wednesday = '2026-12-30'

function entry(diary: DiaryData, date: string, text: string): DiaryData {
  return {
    ...diary,
    entries: { ...diary.entries, [date]: { date, words: [{ id: date, text }], updatedAt: 1 } },
  }
}

function cloudStorage(provider: Provider) {
  const files = new Map<string, string>()
  const rows = () => [...files.keys()].map((name) => ({ name, id: name }))
  const cloud = {
    provider,
    list: vi.fn(async () => backupFiles(rows())),
    listSync: vi.fn(async () => syncFiles(rows())),
    download: vi.fn(async (id: string) => files.get(id)!),
    upload: vi.fn(async (name: string, data: string) => {
      if (files.has(name)) throw new Error('Existing snapshot')
      files.set(name, data)
      return name
    }),
  } satisfies Cloud
  return { cloud, files }
}

function device(cloud: Cloud, data = emptyDiary(), secret = password) {
  const storage = new Map<string, string>()
  const client = new SyncClient(cloud, secret)
  const apply = vi.fn(async (next: DiaryData, expected: DiaryData) => {
    if (expected !== data) throw new Error('Stale local data')
    data = next
  })
  return {
    diary: () => data,
    edit: (change: (before: DiaryData) => DiaryData) => {
      data = change(data)
    },
    apply,
    run(resolution?: SyncResolution) {
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      })
      return client.run({ local: data, active: () => true, current: () => data, apply, resolution })
    },
  }
}

beforeEach(clearSyncCheckpoints)
afterEach(() => vi.unstubAllGlobals())

it.each(['google', 'dropbox'] as const)(
  'syncs new devices and propagates offline changes and deletions on %s',
  async (provider) => {
    const { cloud, files } = cloudStorage(provider)
    const first = device(cloud, entry(emptyDiary(), monday, '첫 번째 기록'))
    const second = device(cloud)
    expect(await first.run()).toBe('done')
    expect([...files.values()][0]).not.toContain('첫 번째 기록')
    expect(await second.run()).toBe('done')
    expect(second.diary()).toEqual(first.diary())
    expect(files.size).toBe(1)

    first.edit((data) => ({ ...data, entries: {} }))
    second.edit((data) => entry(data, tuesday, '오프라인에서 쓴 기록'))
    expect(await first.run()).toBe('done')
    expect(await second.run()).toBe('done')
    expect(await first.run()).toBe('done')
    expect(first.diary()).toEqual(second.diary())
    expect(Object.keys(first.diary().entries)).toEqual([tuesday])
    expect(files.size).toBe(3)
    expect(await cloud.list()).toEqual([])
  },
)

it('keeps concurrent cloud branches and merges them with their common version', async () => {
  const { cloud, files } = cloudStorage('google')
  const first = device(cloud, entry(emptyDiary(), monday, '공통 기록'))
  const second = device(cloud)
  await first.run()
  await second.run()
  const shared: SyncFile[] = await cloud.listSync()
  first.edit((data) => entry(data, tuesday, '첫 기기의 변경'))
  second.edit((data) => entry(data, wednesday, '둘째 기기의 변경'))
  await first.run()
  cloud.listSync.mockResolvedValueOnce(shared)
  await second.run()
  expect(files.size).toBe(3)

  const listings = cloud.listSync.mock.calls.length
  expect(await first.run()).toBe('done')
  expect(cloud.listSync).toHaveBeenCalledTimes(listings + 1)
  expect((await cloud.listSync()).filter((file) => file.parents.length === 2)).toHaveLength(1)
  expect(await second.run()).toBe('done')
  expect(first.diary()).toEqual(second.diary())
  expect(Object.keys(first.diary().entries)).toEqual([monday, tuesday, wednesday])
  expect(files.size).toBe(4)
})

it('requires a choice for edit versus deletion and backs up the losing device records', async () => {
  const { cloud } = cloudStorage('dropbox')
  const first = device(cloud, entry(emptyDiary(), monday, '원래 기록'))
  const second = device(cloud)
  await first.run()
  await second.run()
  first.edit((data) => ({ ...data, entries: {} }))
  second.edit((data) => entry(data, monday, '수정한 기록'))
  await first.run()

  const conflict = await second.run()
  if (typeof conflict !== 'object') throw new Error('Expected a conflict')
  expect(conflict.merge.conflicts.map((row) => [row.key, row.right])).toEqual([
    ['entries:' + monday, undefined],
  ])
  expect(second.diary().entries[monday].words[0].text).toBe('수정한 기록')
  expect(await second.run({ conflict, choice: new Map([['entries:' + monday, 'right']]) })).toBe('done')
  expect(second.diary().entries).toEqual({})
  const [original] = await cloud.list()
  const archived = readBackup(await decryptBackup(await cloud.download(original.id), password))
  expect(archived.entries[monday].words[0].text).toBe('수정한 기록')
})

it('leaves the diary untouched after a wrong password and retries a failed upload', async () => {
  const { cloud, files } = cloudStorage('google')
  const first = device(cloud, entry(emptyDiary(), monday, '처음 쓴 기록'))
  await first.run()
  const second = device(cloud, entry(emptyDiary(), tuesday, '둘째 기기의 기록'), 'wrong password')
  await expect(second.run()).rejects.toThrow(/암호/)
  expect(second.apply).not.toHaveBeenCalled()
  expect(files.size).toBe(1)

  first.edit((data) => entry(data, wednesday, '전송할 기록'))
  cloud.upload.mockRejectedValueOnce(new Error('Offline'))
  await expect(first.run()).rejects.toThrow('Offline')
  expect(await first.run()).toBe('done')
  expect(files.size).toBe(2)
})
