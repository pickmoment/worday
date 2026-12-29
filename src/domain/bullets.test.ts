import { expect, test } from 'vitest'
import { addLog, bulletGlyph, displayWord, migrateTask, setBullet, toggleTask } from './bullets'
import { emptyDiary, removeWord, setRepresentative } from './diary'
import { WORD_LIMIT } from './limits'
import { validateDiary } from './validation'

const from = '2026-12-31'
const to = '2027-01-01'

test('displays note text and the correct mark for each bullet', () => {
  const note = { id: 'note', text: '메모' }
  expect(bulletGlyph(note)).toBe('–')
  expect(displayWord(note)).toBe('메모')
  expect(displayWord({ ...note, bullet: 'task' })).toBe('• 메모')
  expect(displayWord({ ...note, bullet: 'event' })).toBe('○ 메모')
  expect(displayWord({ ...note, bullet: 'done' })).toBe('× 메모')
  expect(displayWord({ ...note, bullet: 'migrated' })).toBe('› 메모')
})

test('keeps entry metadata when switching, completing, and removing bullet marks', () => {
  const written = addLog(emptyDiary(), from, [' 약속 ', '약속'.normalize('NFD'), '전화'], 'task', 100)
  const [task, phone] = written.entries[from].words
  expect(task.text).toBe('약속')
  expect(written.entries[from].words).toHaveLength(2)
  const pinned = setRepresentative(written, from, task.id, 101)
  const completed = toggleTask(pinned, from, task.id, 102)
  expect(completed.entries[from].words[0]).toEqual({ ...task, bullet: 'done' })
  expect(completed.entries[from].updatedAt).toBe(102)
  expect(toggleTask(completed, from, task.id).entries[from].words[0]).toEqual(task)
  const event = setBullet(completed, from, phone.id, 'event')
  expect(toggleTask(event, from, phone.id)).toBe(event)
  expect(event.entries[from].pinnedId).toBe(task.id)
  const note = setBullet(event, from, task.id, undefined)
  expect(note.entries[from].words[0]).toEqual({ id: task.id, text: task.text })
  expect(validateDiary(note)).toEqual(note)
})

test('migrates an open task once, preserving existing words, pinned IDs, and timestamps', () => {
  const withTask = addLog(emptyDiary(), from, ['우체국'], 'task')
  const [task] = withTask.entries[from].words
  const pinned = setRepresentative(withTask, from, task.id)
  const both = addLog(pinned, to, ['약속'], 'event')
  const migrated = migrateTask(both, from, to, task.id, 105)
  expect(migrated.entries[from].words[0]).toEqual({ ...task, bullet: 'migrated' })
  expect(migrated.entries[from].pinnedId).toBe(task.id)
  expect(migrated.entries[from].updatedAt).toBe(105)
  expect(migrated.entries[to].words[0]).toEqual(both.entries[to].words[0])
  expect(migrated.entries[to].words[1]).toMatchObject({ text: task.text, bullet: 'task', moves: 1 })
  expect(migrated.entries[to].words[1].id).not.toBe(task.id)
  expect(migrated.entries[to].updatedAt).toBe(105)
  expect(migrateTask(migrated, from, '2027-01-02', task.id)).toBe(migrated)
  expect(validateDiary(migrated)).toEqual(migrated)
  expect(validateDiary(removeWord(migrated, from, task.id)).entries[from]).toBeUndefined()
})

test('keeps the task open when its destination is invalid, contains a duplicate, or is full', () => {
  const source = addLog(emptyDiary(), from, ['우체국'], 'task')
  const [task] = source.entries[from].words
  for (const date of [from, '2026-12-30', '2027-02-29']) {
    expect(migrateTask(source, from, date, task.id)).toBe(source)
  }
  const duplicate = addLog(source, to, ['우체국'], undefined)
  expect(migrateTask(duplicate, from, to, task.id)).toBe(duplicate)
  const full = addLog(
    source,
    to,
    Array.from({ length: WORD_LIMIT }, (_, index) => `메모 ${index}`),
    'event',
  )
  expect(migrateTask(full, from, to, task.id)).toBe(full)
  const done = toggleTask(source, from, task.id)
  expect(migrateTask(done, from, to, task.id)).toBe(done)
})

test('rejects unknown bullet types', () => {
  const tasks = addLog(emptyDiary(), from, ['우체국'], 'task')
  const entry = tasks.entries[from]
  expect(() =>
    validateDiary({
      ...tasks,
      entries: { [from]: { ...entry, words: [{ ...entry.words[0], bullet: 'meeting' }] } },
    }),
  ).toThrow()
})
