import { afterEach, describe, expect, it, vi } from 'vitest'
import { setBullet } from '../../domain/bullets'
import { addWords, emptyDiary, recordPractice, setGoal, setRepresentative } from '../../domain/diary'
import { addHabit, addPlan, assignPlan, monthPlans, setReflection, toggleHabit } from '../../domain/planner'
import { validateDiary } from '../../domain/validation'
import { AuthorizationExpired, backupFiles, backupName, syncFiles } from './cloud'
import { decryptBackup, encryptBackup } from './crypto'
import { googleDrive } from './google'
import { dropbox } from './dropbox'
import { bookKey, compareDiaries, planRestore, readBackup, serializeDiary } from './restore'

const month = '2026-12'
const day = '2026-12-03'
const second = '2026-12-04'
function diary(title = '소설 한 권', date = day) {
  const data = setGoal(emptyDiary(), month, { value: '책', title, action: '두 쪽 읽기' })
  return recordPractice(data, date)
}

describe('restore review', () => {
  it('keeps written pages when a file includes empty rows and unrelated metadata', () => {
    const diary = addWords(emptyDiary(), day, ['내가 쓴 일기'])
    const raw = {
      ...diary,
      settings: { ...diary.settings, extra: 'unknown' },
      entries: {
        [day]: { ...diary.entries[day], extra: true },
        [second]: { date: second, words: [], updatedAt: 123 },
      },
    }
    const backup = readBackup(JSON.stringify(raw))
    expect(backup).toEqual(diary)
    expect(serializeDiary(backup)).toEqual(serializeDiary(diary))
    expect(compareDiaries(diary, backup).entries.duplicates).toBe(1)
  })

  it('restores monthly plans, habit dates and reflections independently of the same month’s goal', () => {
    const week = '2026-12-06'
    const local = setReflection(diary(), week, '산책')
    let planned = addHabit(addPlan(diary('다른 목표'), month, '세탁'), month, '독서')
    planned = toggleHabit(planned, month, planned.books[month].habits[0].id, day)
    const incoming = setReflection(planned, week, '점심에 한 쪽')
    const backup = readBackup(serializeDiary(incoming))
    expect(backup.books).toEqual(incoming.books)
    expect(compareDiaries(emptyDiary(), backup).books.additions).toEqual([month])
    expect(compareDiaries(incoming, backup).books.duplicates).toBe(1)
    expect(compareDiaries(local, backup).books.conflicts).toEqual([month])
    expect(planRestore(local, backup, new Set([month])).data.books).toEqual(local.books)
    const merged = planRestore(local, backup, new Set([bookKey(month)])).data
    expect(merged.goals).toEqual(local.goals)
    expect(merged.books).toEqual(backup.books)
    expect(validateDiary(merged)).toEqual(merged)
  })

  it('compares and preserves inspiration, migration counts, plan months and exact schedule destinations', () => {
    const local = addWords(emptyDiary(), day, ['서점'])
    const word = local.entries[day].words[0]
    word.bullet = 'scheduled'
    word.scheduledFor = '2027-01'
    for (const change of [{ inspired: true }, { moves: 2 }, { planMonth: month }, { scheduledFor: second }]) {
      const changed = structuredClone(local)
      Object.assign(changed.entries[day].words[0], change)
      const backup = readBackup(serializeDiary(changed))
      expect(backup).toEqual(changed)
      expect(compareDiaries(local, backup).entries.conflicts).toEqual([day])
    }
  })

  it('never duplicates one plan across monthly and dated lists or across two dates', () => {
    const unassigned = addPlan(emptyDiary(), month, '책 반납')
    const id = unassigned.books[month].plans[0].id
    const assigned = assignPlan(unassigned, month, id, day)
    const moved = assignPlan(assigned, month, id, second)
    for (const [local, incoming] of [
      [unassigned, assigned],
      [assigned, moved],
    ]) {
      const backup = readBackup(serializeDiary(incoming))
      const defaults = planRestore(local, backup, new Set())
      expect(defaults.placements).toHaveLength(1)
      expect(validateDiary(defaults.data)).toEqual(local)
      const selected = planRestore(local, backup, new Set([defaults.placements[0].key]))
      expect(monthPlans(validateDiary(selected.data), month)).toEqual(monthPlans(incoming, month))
    }
    // Selecting the incoming book first can reintroduce a previously assigned plan.
    const book = bookKey(month)
    const review = planRestore(assigned, unassigned, new Set([book]))
    expect(review.placements).toHaveLength(1)
    expect(validateDiary(review.data)).toEqual(assigned)
    const switched = planRestore(assigned, unassigned, new Set([book, review.placements[0].key]))
    expect(validateDiary(switched.data)).toEqual(unassigned)
  })

  it('keeps other records and removes obsolete pins when a plan moves on restore', () => {
    const planned = addPlan(emptyDiary(), month, '반납')
    const id = planned.books[month].plans[0].id
    const local = setRepresentative(addWords(assignPlan(planned, month, id, day), day, ['커피']), day, id)
    const incoming = assignPlan(planned, month, id, second)
    const { placements } = planRestore(local, incoming, new Set())
    const result = planRestore(local, incoming, new Set([placements[0].key]))
    const restored = validateDiary(result.data)
    expect(restored.entries[day].words.map((word) => word.text)).toEqual(['커피'])
    expect(restored.entries[day].pinnedId).toBeUndefined()
    expect(restored.entries[second].words[0].id).toBe(id)
    expect(local.entries[day].pinnedId).toBe(id)
  })

  it('keeps backup comparison stable after IndexedDB reorders keys, omitting unrelated fields', () => {
    const source = addWords(diary('소설 한 권', second), day, ['먼저'])
    const rows = Object.entries(source.entries).reverse()
    const reordered = { ...source, entries: Object.fromEntries(rows), draft: '초안' }
    expect(serializeDiary(source)).toEqual(serializeDiary(reordered))
    expect(serializeDiary(reordered)).not.toContain('초안')
  })

  it('preserves word order, pins and practice links on a new device and counts a repeat as duplicates', () => {
    const local = addWords(diary(), day, ['귤 두 알', '퇴근길'])
    const pinned = setRepresentative(local, day, local.entries[day].words[2].id)
    const backup = readBackup(JSON.stringify(pinned))
    const result = planRestore(emptyDiary(), backup, new Set())
    expect(validateDiary(result.data)).toEqual(pinned)
    expect(result.detached).toEqual([])
    const review = compareDiaries(result.data, backup)
    expect(review.goals.duplicates).toBe(1)
    expect(review.entries.duplicates).toBe(1)
  })

  it('preserves multiline writing and restores a changed sound preference only when selected', () => {
    const local = addWords(emptyDiary(), day, ['시작\n이어 쓴 내용'])
    const silent = readBackup(
      serializeDiary({ ...local, settings: { ...local.settings, writingSound: 'off' } }),
    )
    expect(silent.entries[day].words[0].text).toBe('시작\n이어 쓴 내용')
    expect(compareDiaries(local, silent).settings).toBe(true)
    expect(planRestore(local, silent, new Set()).data.settings).toEqual(local.settings)
    expect(planRestore(local, silent, new Set(['settings'])).data.settings.writingSound).toBe('off')
  })

  it('rejects bad formats, dates and dangling links before any merge', () => {
    expect(() => readBackup('bad json')).toThrow()
    expect(() => readBackup(JSON.stringify({ ...diary(), version: 2 }))).toThrow()
    expect(() => readBackup(JSON.stringify(diary()).replaceAll(day, '2026-12-32'))).toThrow()
    expect(() => readBackup(JSON.stringify({ ...diary(), goals: {} }))).toThrow()
  })

  it('distinguishes notes, events and each task state even when the text is unchanged', () => {
    const note = addWords(emptyDiary(), day, ['도서관'])
    const id = note.entries[day].words[0].id
    const states = [undefined, 'task', 'event', 'done', 'migrated'] as const
    const versions = states.map((bullet) => setBullet(note, day, id, bullet))
    for (const [index, source] of versions.entries()) {
      const incoming = readBackup(serializeDiary(source))
      expect(incoming.entries[day].words[0].bullet).toBe(states[index])
      for (const [other, local] of versions.entries()) {
        const review = compareDiaries(local, incoming)
        expect(review.entries.conflicts).toEqual(index === other ? [] : [day])
        expect(planRestore(local, incoming, new Set()).data).toEqual(local)
        expect(planRestore(local, incoming, new Set([day])).data).toEqual(incoming)
      }
    }
  })

  it('requires a separate choice for each conflict and retains unselected local records', () => {
    const local = diary()
    const incoming = addWords(diary('동화 한 권'), day, ['점심'])
    incoming.settings.theme = 'dark'
    const review = compareDiaries(local, incoming)
    expect(review.entries.conflicts).toEqual([day])
    expect(review.goals.conflicts).toEqual([month])
    expect(review.settings).toBe(true)
    expect(planRestore(local, incoming, new Set()).data).toEqual(local)
    expect(planRestore(local, incoming, new Set([month, day, 'settings'])).data).toEqual(incoming)
    expect(planRestore(local, incoming, new Set([day])).detached).toEqual([day])
    expect(local.entries[day].goalLink).toBeDefined()
    expect(incoming.entries[day].goalLink).toBeDefined()
  })

  it('relinks equal goals with different ids, flags incompatible practice links in either direction', () => {
    const local = diary()
    const extra = diary('소설 한 권', second)
    const compatible = planRestore(local, extra, new Set())
    expect(compatible.detached).toEqual([])
    expect(compatible.data.entries[second].goalLink?.goalId).toBe(local.goals[month].id)
    const other = diary('다른 책', second)
    expect(planRestore(local, other, new Set()).detached).toEqual([second])
    const replace = planRestore(local, other, new Set([month]))
    expect(replace.detached).toEqual([day])
    expect(validateDiary(replace.data).entries[day].goalLink).toBeUndefined()
  })
})

describe('encrypted file', () => {
  it('round-trips in Web Crypto, uses fresh randomness and rejects an incorrect password', async () => {
    const text = JSON.stringify(diary())
    const passphrase = '테스트용 암호예요'
    const file = await encryptBackup(text, passphrase)
    expect(file).not.toContain(passphrase)
    expect(file).not.toContain('소설')
    expect(file).not.toBe(await encryptBackup(text, passphrase))
    expect(await decryptBackup(file, passphrase)).toEqual(text)
    await expect(decryptBackup(file, 'wrong password')).rejects.toThrow(/암호/)
    await expect(decryptBackup('{}', passphrase)).rejects.toThrow(/손상/)
  })
})

function requests() {
  const fetch = vi.fn<typeof globalThis.fetch>()
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
afterEach(() => vi.unstubAllGlobals())

describe('cloud storage adapters', () => {
  const name = backupName(new Date('2026-12-03T09:00:00Z'))
  const later = backupName(new Date('2026-12-04T09:00:00Z'))
  const first = { id: '1', name }
  const last = { id: '2', name: later }

  it('only lists named backups and orders them newest first', () => {
    expect(backupFiles([first, { id: '3', name: 'random.json' }, last]).map((x) => x.id)).toEqual(['2', '1'])
    expect(name).not.toEqual(backupName(new Date('2026-12-03T09:00:00Z')))
  })

  it('finds sync snapshots through both providers and excludes them from manual backup lists', async () => {
    const revision = crypto.randomUUID()
    const parent = crypto.randomUUID()
    const item = { id: 'snapshot', name: `worday-sync-${revision}.${parent}.json` }
    const fetch = requests()
      .mockResolvedValueOnce(Response.json({ files: [first, item] }))
      .mockResolvedValueOnce(
        Response.json({
          entries: [
            { ...item, '.tag': 'file' },
            { ...first, '.tag': 'file' },
          ],
        }),
      )
    const expected = [{ ...item, revision, parents: [parent] }]
    expect(await googleDrive('test', 60).listSync()).toEqual(expected)
    expect(new URL(String(fetch.mock.calls[0][0])).searchParams.get('q')).toContain('worday-sync-')
    expect(await dropbox('test', 60).listSync()).toEqual(expected)
    expect(backupFiles([first, item])).toEqual([{ ...first, time: Date.parse('2026-12-03T09:00:00Z') }])
    expect(syncFiles([{ ...item, name: 'some-worday-sync-' + revision + '.json' }])).toEqual([])
  })

  it('paginates Google Drive, then creates the folder and an independent file on explicit upload', async () => {
    const fetch = requests()
      .mockResolvedValueOnce(Response.json({ files: [first], nextPageToken: 'cursor' }))
      .mockResolvedValueOnce(Response.json({ files: [last] }))
      .mockResolvedValueOnce(Response.json({ files: [] }))
      .mockResolvedValueOnce(Response.json({ id: 'folder-id' }))
      .mockResolvedValueOnce(Response.json({ id: 'file-id' }))
    const drive = googleDrive('test', 60)
    expect((await drive.list()).map((file) => file.id)).toEqual(['2', '1'])
    expect(fetch).toHaveBeenCalledTimes(2)
    await drive.upload(name, 'encrypted-content')
    const upload = fetch.mock.calls[4][1]
    expect(upload?.method).toBe('POST')
    expect(upload?.cache).toBe('no-store')
    expect(upload?.body).toContain('folder-id')
    expect(upload?.body).toContain('encrypted-content')
  })

  it('uses Dropbox pagination, lists files only, downloads by id and never overwrites', async () => {
    const fetch = requests()
      .mockResolvedValueOnce(
        Response.json({ entries: [{ ...first, '.tag': 'file' }], has_more: true, cursor: 'next' }),
      )
      .mockResolvedValueOnce(Response.json({ entries: [{ ...last, '.tag': 'folder' }] }))
      .mockResolvedValueOnce(new Response('encrypted-content'))
      .mockResolvedValueOnce(Response.json({ id: 'new' }))
    const box = dropbox('test', 60)
    expect((await box.list()).map((file) => file.id)).toEqual(['1'])
    expect(await box.download('1')).toBe('encrypted-content')
    await box.upload(later, 'encrypted-content')
    const upload = fetch.mock.calls[3][1]
    const arg = new Headers(upload?.headers).get('Dropbox-API-Arg')
    expect(JSON.parse(arg!)).toEqual({ path: '/' + later, mode: 'add', strict_conflict: true })
  })

  it('reports expired permission, quota errors, network failures and unconfirmed uploads', async () => {
    const fetch = requests()
      .mockResolvedValueOnce(new Response('', { status: 401 }))
      .mockResolvedValueOnce(new Response('storageQuotaExceeded', { status: 403 }))
      .mockRejectedValueOnce(new TypeError())
      .mockResolvedValueOnce(Response.json({}))
    const box = dropbox('test', 60)
    await expect(box.list()).rejects.toBeInstanceOf(AuthorizationExpired)
    await expect(googleDrive('test', 60).list()).rejects.toThrow(/공간/)
    await expect(box.upload(name, 'encrypted')).rejects.toThrow(/연결/)
    await expect(box.upload(name, 'encrypted')).rejects.toThrow(/확인/)
    await expect(dropbox('test', -1).list()).rejects.toBeInstanceOf(AuthorizationExpired)
    expect(fetch).toHaveBeenCalledTimes(4)
  })
})
