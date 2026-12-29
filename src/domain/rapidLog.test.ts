import { expect, test } from 'vitest'
import {
  changeDraft,
  draftText,
  moveLine,
  appendLog,
  parseLog,
  migrateTask,
  toggleImportant,
  setBullet,
} from './bullets'
import { emptyDiary } from './diary'
import { validateDiary } from './validation'

const date = '2026-12-29'
test('one log per line, preserving commas, shortcuts and ordinary punctuation', () => {
  expect(
    parseLog('  [ ] 책 반납\r\n* o 카페, 두 시\n\n - 저녁, 따뜻한 차\n! 글감\nx 정리\n-3도', 'task'),
  ).toEqual([
    { text: '책 반납', bullet: 'task' },
    { text: '카페, 두 시', bullet: 'event', important: true },
    { text: '저녁, 따뜻한 차' },
    { text: '글감', bullet: 'idea' },
    { text: '정리', bullet: 'done' },
    { text: '-3도', bullet: 'task' },
  ])
})
test('multiple lines are saved together and duplicate batches refused without a partial save', () => {
  const before = appendLog(emptyDiary(), date, parseLog('o 만남\n- 비 오는 날'))
  expect(before.entries[date].words).toHaveLength(2)
  expect(appendLog(before, date, parseLog('[] 새 일\n만남'))).toBe(before)
  expect(appendLog(before, date, parseLog('새 일\n새 일'))).toBe(before)
})
test('cancelled tasks stay behind, while important tasks keep their mark when moved', () => {
  const data = appendLog(emptyDiary(), date, parseLog('[] 우체국'))
  const id = data.entries[date].words[0].id
  const starred = toggleImportant(data, date, id)
  const cancelled = setBullet(starred, date, id, 'cancelled')
  expect(migrateTask(cancelled, date, '2026-12-30', id)).toBe(cancelled)
  const moved = migrateTask(starred, date, '2026-12-30', id)
  expect(validateDiary(moved).entries['2026-12-30'].words[0]).toMatchObject({
    important: true,
    bullet: 'task',
  })
  expect(validateDiary(cancelled)).toEqual(cancelled)
  expect(toggleImportant(starred, date, id).entries[date].words[0].important).toBeUndefined()
})
test('line moves preserve marks, pins and goal links without mutating the original', () => {
  const data = appendLog(emptyDiary(), date, parseLog('* [] 책 반납\n산책\no 약속'))
  const entry = data.entries[date]
  const [a, b, c] = entry.words
  entry.pinnedId = b.id
  entry.goalLink = { goalId: 'goal', wordId: a.id }
  const moved = moveLine(data, date, a.id, c.id, 123)
  expect(moved.entries[date]).toEqual({ ...entry, updatedAt: 123, words: [b, c, a] })
  expect(entry.words).toEqual([a, b, c])
  expect(moveLine(moved, date, c.id, 'unknown')).toBe(moved)
  expect(moveLine(moved, date, 'unknown', a.id)).toBe(moved)
  expect(moveLine(moved, date, c.id, c.id)).toBe(moved)
})

test('typed breaks survive insertion, paste, editing, deletion and validation as one item', () => {
  let draft = changeDraft('* [] 반납', '* [] 반납\n', 8, true)
  draft = changeDraft(draft, '* [] 반납\n! 가방\no 모임', 17, false)
  expect(draftText(draft)).toBe('* [] 반납\n! 가방\no 모임')
  const edited = changeDraft(draft, '* [] 책 반납\n! 가방\no 모임', 7, false)
  const data = appendLog(emptyDiary(), date, parseLog(edited))
  expect(validateDiary(data).entries[date].words).toMatchObject([
    { text: '책 반납\n! 가방', bullet: 'task', important: true },
    { text: '모임', bullet: 'event' },
  ])
  const merged = changeDraft(edited, '* [] 책 반납! 가방\no 모임', 9, false)
  expect(parseLog(merged)[0].text).toBe('책 반납! 가방')
})
test('priority and inspiration can be written together with a task marker', () => {
  expect(parseLog('* ! [] 사진 찍기')).toEqual([
    { text: '사진 찍기', important: true, inspired: true, bullet: 'task' },
  ])
  expect(parseLog('! 좋은 날')).toEqual([{ text: '좋은 날', bullet: 'idea' }])
})
