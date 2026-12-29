import 'fake-indexeddb/auto'
import { Dexie } from 'dexie'
import { afterEach, expect, test, vi } from 'vitest'
import { addWords, emptyDiary, recordPractice, setGoal } from '../domain/diary'
import { addHabit, addPlan, assignPlan, setReflection, toggleHabit } from '../domain/planner'
import { DiaryConflictError, DiaryRepository } from './diaryRepository'
import { advance, applyEdit, emptyHistory, nextEdit, recordEdit } from '../domain/editHistory'
import { DiaryStore } from './useDiary'

const databases = new Map<string, DiaryRepository[]>()

function repositories(count = 1): DiaryRepository[] {
  const name = `worday-test-${crypto.randomUUID()}`
  const instances = Array.from({ length: count }, () => new DiaryRepository(name))
  databases.set(name, instances)
  return instances
}

afterEach(async () => {
  for (const [name, instances] of databases) {
    instances.forEach((instance) => instance.close())
    await Dexie.delete(name)
  }
  databases.clear()
})

test('adds the books table without clearing existing rows or pre-book edits', async () => {
  const name = 'worday-test-' + crypto.randomUUID()
  const legacy = new Dexie(name)
  legacy.version(2).stores({ entries: 'date', goals: 'month', drafts: 'date', metadata: 'key', edits: 'id' })
  const date = '2026-12-31'
  const data = addWords(emptyDiary(), date, ['해넘이'])
  const entry = data.entries[date]
  try {
    await legacy.table('entries').put(entry)
    await legacy.table('drafts').put({ date, text: '초안' })
    await legacy.table('edits').put({ id: 'old', entries: [{ key: date, after: entry }], goals: [] })
    await legacy.table('metadata').put({
      key: 'diary',
      version: 1,
      revision: 1,
      settings: data.settings,
      editIds: ['old'],
      position: 1,
    })
  } finally {
    legacy.close()
  }
  const repository = new DiaryRepository(name)
  databases.set(name, [repository])
  const previous = await repository.load()
  expect(previous.data).toEqual(data)
  expect(previous.drafts[date]).toBe('초안')
  const edit = nextEdit(previous.history, 'undo')!
  expect(edit.books).toEqual([])
  expect(applyEdit(previous.data, edit, 'undo')).toEqual(emptyDiary())
})

test('writes assigned plans and their book together, undoing and redoing the move after reopening', async () => {
  const [first, second] = repositories(2)
  const month = '2026-12'
  const date = '2026-12-03'
  const initial = await first.load()
  let data = addHabit(addPlan(initial.data, month, '책 반납'), month, '걷기')
  data = toggleHabit(data, month, data.books[month].habits[0].id, date)
  data = setReflection(data, '2026-12-06', '산책 후 독서')
  const id = data.books[month].plans[0].id
  const planned = await first.commit(initial, initial, { data, drafts: {} })
  const assigned = assignPlan(data, month, id, date)
  await first.commit(planned, planned, { data: assigned, drafts: {} })
  first.close()
  const reopened = await second.load()
  expect(reopened.data).toEqual(assigned)
  expect(reopened.data.books[month].plans).toEqual([])
  expect(reopened.data.entries[date].words[0]).toMatchObject({ id, planMonth: month })
  const edit = nextEdit(reopened.history, 'undo')!
  expect(edit.books.map((row) => row.key)).toEqual([month])
  expect(edit.entries.map((row) => row.key)).toEqual([date])
  const undone = await second.commit(
    reopened,
    reopened,
    { data: applyEdit(reopened.data, edit, 'undo'), drafts: {} },
    { action: { type: 'undo', id: edit.id } },
  )
  expect((await second.load()).data).toEqual(data)
  expect(applyEdit(undone.data, nextEdit(undone.history, 'redo')!, 'redo')).toEqual(assigned)
})

test('merges separate months across tabs and rejects a conflicting book write atomically', async () => {
  const [first, second] = repositories(2)
  const original = await first.load()
  const a = addPlan(original.data, '2026-12', '산책')
  const b = addPlan(original.data, '2027-01', '눈 구경')
  await first.commit(original, original, { data: a, drafts: {} })
  const both = await second.commit(original, original, { data: b, drafts: {} })
  expect(both.data.books).toEqual({ ...a.books, ...b.books })
  expect(nextEdit(both.history, 'undo')?.books.map((row) => row.key)).toEqual(['2027-01'])
  const conflicting = addWords(addPlan(original.data, '2026-12', '독서'), '2026-12-03', ['오후'])
  await expect(second.commit(original, original, { data: conflicting, drafts: {} })).rejects.toThrow(
    DiaryConflictError,
  )
  expect(await first.load()).toEqual(both)
})

test('book-only edits share the 100-step history limit', () => {
  let history = emptyHistory()
  let data = emptyDiary()
  for (let i = 1; i <= 101; i++) {
    const next = setReflection(data, '2026-12-06', '회고 ' + i)
    history = advance(history, recordEdit(data, next))
    data = next
  }
  expect(history.edits).toHaveLength(100)
  expect(history.edits[0].books[0].before?.reflections['2026-12-06']).toBe('회고 1')
})

test('commits entries, linked goals and a draft change together and reopens them', async () => {
  const [writer, reader] = repositories(2)
  const original = await writer.load()
  const date = '2026-12-31'
  const drafted = await writer.commit(original, original, { ...original, drafts: { [date]: '읽' } })
  const goal = setGoal(drafted.data, '2026-12', { value: '여유', title: '독서', action: '한 쪽 읽기' })
  const written = await writer.commit(drafted, drafted, { data: recordPractice(goal, date), drafts: {} })
  writer.close()
  expect(await reader.load()).toEqual(written)
  expect(written.data.entries[date].goalLink?.goalId).toBe(written.data.goals['2026-12'].id)
  expect(written.drafts).toEqual({})
})

test('merges concurrent writes to different dates and rejects overlap before writing any of it', async () => {
  const [first, second] = repositories(2)
  const original = await first.load()
  const firstDate = '2026-12-29'
  const secondDate = '2026-12-30'
  await Promise.all([
    first.commit(original, original, { data: addWords(original.data, firstDate, ['노을']), drafts: {} }),
    second.commit(original, original, { data: addWords(original.data, secondDate, ['바람']), drafts: {} }),
  ])
  const merged = await second.load()
  expect(Object.keys(merged.data.entries).sort()).toEqual([firstDate, secondDate])
  expect(merged.revision).toBe(2)

  const overlap = { data: addWords(original.data, firstDate, ['책']), drafts: { [secondDate]: '남겨 둔 글' } }
  await expect(first.commit(original, original, overlap)).rejects.toBeInstanceOf(DiaryConflictError)
  expect(await second.load()).toEqual(merged)
  const chosen = await first.commit(original, original, overlap, { overwrite: true })
  expect(chosen.data.entries[firstDate].words[0].text).toBe('책')
  expect(chosen.data.entries[secondDate].words[0].text).toBe('바람')
  expect(chosen.drafts[secondDate]).toBe('남겨 둔 글')
})

test('rejects restoring data built on a stale revision without changing the diary', async () => {
  const [writer, restorer] = repositories(2)
  const earlier = await restorer.load()
  const later = await writer.commit(earlier, earlier, {
    data: addWords(earlier.data, '2026-12-29', ['먼저 쓴 일기']),
    drafts: {},
  })
  await expect(
    restorer.commit(earlier, earlier, { data: emptyDiary(), drafts: {} }, { requireCurrent: true }),
  ).rejects.toBeInstanceOf(DiaryConflictError)
  expect(await restorer.load()).toEqual(later)
})

test('displays unsaved edits on failure and retries the same write', async () => {
  const [repository] = repositories()
  const store = new DiaryStore(repository)
  const unsubscribe = store.subscribe(() => {})
  try {
    await vi.waitFor(() => expect(store.getSnapshot().loading).toBe(false))
    const commit = vi.spyOn(repository, 'commit').mockRejectedValueOnce(new Error('quota'))
    const date = '2026-12-29'
    store.getSnapshot().update((data) => addWords(data, date, ['나무']), { date, text: '초안' })
    expect(store.getSnapshot().data.entries[date].words[0].text).toBe('나무')
    expect(store.getSnapshot().saving).toBe(true)
    await vi.waitFor(() => expect(store.getSnapshot().error).not.toBeNull())
    expect(store.getSnapshot().drafts[date]).toBe('초안')
    expect((await repository.load()).data.entries[date]).toBeUndefined()
    store.getSnapshot().retry()
    await vi.waitFor(() => expect(store.getSnapshot().saving).toBe(false))
    expect(store.getSnapshot().error).toBeNull()
    expect((await repository.load()).data.entries[date].words[0].text).toBe('나무')
    expect(commit).toHaveBeenCalledTimes(2)
  } finally {
    unsubscribe()
  }
})

test('observes writes from another connection and rejects a restore reviewed against an old snapshot', async () => {
  const [repository, otherTab] = repositories(2)
  const store = new DiaryStore(repository)
  const unsubscribe = store.subscribe(() => {})
  try {
    await vi.waitFor(() => expect(store.getSnapshot().loading).toBe(false))
    const reviewed = store.getSnapshot().data
    const before = await otherTab.load()
    const date = '2026-12-29'
    const written = await otherTab.commit(before, before, {
      data: addWords(before.data, date, ['노을']),
      drafts: {},
    })
    await vi.waitFor(() => expect(store.getSnapshot().data).toEqual(written.data))
    const backup = addWords(emptyDiary(), '2026-12-28', ['책'])
    await expect(store.getSnapshot().restore(backup, reviewed)).rejects.toThrow()
    expect((await otherTab.load()).data).toEqual(written.data)
  } finally {
    unsubscribe()
  }
})
test('keeps the last 100 committed edits, persists undo and redo, and drops the replaced branch', async () => {
  const [repository] = repositories()
  const store = new DiaryStore(repository)
  const unsubscribe = store.subscribe(() => {})
  const state = store.getSnapshot
  const date = '2026-12-29'
  const settled = async () => {
    await vi.waitFor(() => expect(state().saving).toBe(false), { timeout: 5000 })
    expect(state().error).toBeNull()
    return repository.load()
  }
  try {
    await vi.waitFor(() => expect(state().ready).toBe(true))
    for (let i = 0; i < 102; i++) state().update((data) => addWords(data, date, ['기록 ' + i]))
    expect(state().history.position).toBe(100)
    expect((await settled()).history.edits).toHaveLength(100)
    for (let i = 0; i < 100; i++) expect(state().step('undo')).toBeDefined()
    expect(state().step('undo')).toBeUndefined()
    expect(state().data.entries[date].words.map((w) => w.text)).toEqual(['기록 0', '기록 1'])
    expect((await settled()).history.position).toBe(0)
    state().setDraft(date, '작성 중')
    state().update((data) => ({ ...data, settings: { ...data.settings, theme: 'dark' } }))
    expect(state().step('redo')).toBeDefined()
    const reopened = await settled()
    expect(reopened.history.position).toBe(1)
    expect(reopened.drafts[date]).toBe('작성 중')
    expect(reopened.data.settings.theme).toBe('dark')
    expect(reopened.data.entries[date].words.at(-1)?.text).toBe('기록 2')
    state().update((data) => addWords(data, date, ['새 갈래']))
    expect(state().step('redo')).toBeUndefined()
    expect((await settled()).history.edits).toHaveLength(2)
    await state().restore(emptyDiary())
    expect(state().step('undo')).toBeUndefined()
    state().update((data) => addWords(data, date, ['마지막 기록']))
    await settled()
    await state().clear()
    expect((await repository.load()).history.edits).toHaveLength(0)
  } finally {
    unsubscribe()
  }
}, 15000)

test('undo cannot consume a more recent edit committed in another tab', async () => {
  const [first, second] = repositories(2)
  const initial = await first.load()
  const original = await first.commit(initial, initial, {
    data: addWords(initial.data, '2026-12-25', ['산책']),
    drafts: {},
  })
  const edit = nextEdit(original.history, 'undo')!
  const other = await second.commit(original, original, {
    data: addWords(original.data, '2026-12-26', ['독서']),
    drafts: {},
  })
  await expect(
    first.commit(
      original,
      original,
      {
        data: applyEdit(original.data, edit, 'undo'),
        drafts: {},
      },
      { action: { type: 'undo', id: edit.id } },
    ),
  ).rejects.toThrow(DiaryConflictError)
  expect(await first.load()).toEqual(other)
})

test('coalesces queued drafts without crossing a date or a committed edit', async () => {
  const [repository] = repositories()
  const store = new DiaryStore(repository)
  const stop = store.subscribe(() => {})
  try {
    await vi.waitFor(() => expect(store.getSnapshot().ready).toBe(true))
    const commit = vi.spyOn(repository, 'commit')
    const { setDraft, update } = store.getSnapshot()
    const date = '2026-12-24'
    setDraft(date, 'a')
    setDraft(date, 'ab')
    setDraft(date, 'abc')
    setDraft('2026-12-25', 'next')
    update((data) => addWords(data, date, ['abc']), { date, text: '' })
    setDraft(date, '1')
    setDraft(date, '12')
    await vi.waitFor(() => expect(store.getSnapshot().saving).toBe(false))
    expect(commit.mock.calls.map(([, , after]) => after.drafts[date])).toEqual([
      'a',
      'abc',
      'abc',
      undefined,
      '12',
    ])
    const saved = await repository.load()
    expect(saved.data.entries[date].words[0].text).toBe('abc')
    expect(saved.drafts).toEqual({ [date]: '12', '2026-12-25': 'next' })
    expect(saved.history.edits).toHaveLength(1)
  } finally {
    stop()
  }
})

test('validates edited rows and cross-row links even on the local fast path', async () => {
  const [repo] = repositories()
  const month = '2026-12',
    date = '2026-12-01'
  const initial = await repo.load()
  const goal = setGoal(addPlan(initial.data, month, '걷기'), month, {
    value: '배움',
    title: '독서',
    action: '읽기',
  })
  const data = recordPractice(goal, date)
  const saved = await repo.commit(initial, initial, { data, drafts: {} })
  expect(saved.data).toBe(data)
  const page = data.entries[date]
  const book = data.books[month]
  const plan = book.plans[0]
  const badEntry = (words: typeof page.words) => ({
    ...data,
    entries: { ...data.entries, [date]: { ...page, words } },
  })
  for (const invalid of [
    badEntry([...page.words, page.words[0]]),
    badEntry([{ ...page.words[0], text: ' ' }]),
    badEntry([...page.words, { ...plan, planMonth: month }]),
    { ...data, books: { [month]: { ...book, plans: [plan, plan] } } },
    { ...data, goals: {} },
  ]) {
    await expect(async () => repo.commit(saved, saved, { data: invalid, drafts: {} })).rejects.toThrow(
      '유효하지 않은',
    )
  }
  expect(await repo.load()).toEqual(saved)
})

test('separate valid changes cannot introduce duplicate plan IDs across tabs', async () => {
  const [a, b] = repositories(2)
  const date = '2026-04-15',
    month = '2026-04'
  const start = await a.load()
  const book = addPlan(start.data, month, '계획')
  const assigned = assignPlan(book, month, book.books[month].plans[0].id, date)
  const dayOnly = { ...assigned, books: {} }
  const first = await a.commit(start, start, { data: book, drafts: {} })
  await expect(b.commit(start, start, { data: dayOnly, drafts: {} })).rejects.toThrow(DiaryConflictError)
  expect(await a.load()).toEqual(first)
})
