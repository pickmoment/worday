import { test, expect } from 'vitest'
import { readCast, sum } from './casting'
import book from './book.json'
import { topics } from '../../domain/types'
import { appendLog } from '../../domain/bullets'
import { emptyDiary } from '../../domain/diary'
import { compareDiaries, readBackup, serializeDiary } from '../backup/restore'

test('삼전법의 6·7·8·9 빈도는 1:3:3:1이다', () => {
  const outcomes = Array.from({ length: 8 }, (_, bits) => sum([0, 1, 2].map((i) => 2 + ((bits >> i) & 1))))
  expect(outcomes.sort()).toEqual([6, 7, 7, 7, 8, 8, 8, 9])
})
test('64괘와 여섯 효의 음양 및 분야별 해설이 원문과 맞물린다', () => {
  expect(book).toHaveLength(64)
  for (let bits = 0; bits < 64; bits++) {
    const lines = Array.from({ length: 6 }, (_, i) => ((bits >> i) & 1 ? 7 : 8))
    const { primary, related } = readCast(lines)
    expect(related).toBe(primary)
    const item = book[primary - 1]
    expect(item.lines).toHaveLength(primary <= 2 ? 7 : 6)
    expect(item.advice).toHaveLength(topics.length)
    expect(item.advice.every(Boolean)).toBe(true)
    expect(item.judgment && item.translation && item.action && item.prompt).toBeTruthy()
    lines.forEach((n, i) => {
      const polarity = n === 7 ? '九' : '六'
      const position = '初二三四五上'[i]
      expect(item.lines[i].original).toMatch(
        new RegExp('^' + (i === 0 || i === 5 ? position + polarity : polarity + position) + '：.+'),
      )
      expect(item.lines[i].gloss.length).toBeGreaterThan(1)
    })
  }
})
test('4,096가지가 서로 다른 본괘와 지괘 쌍을 이루고 변점법에 맞는 효를 읽는다', () => {
  const pairs = new Set<string>()
  for (let bits = 0; bits < 4096; bits++) {
    const lines = Array.from({ length: 6 }, (_, i) => 6 + ((bits >> (i * 2)) & 3))
    const { primary, related, focus, moving, special, after } = readCast(lines)
    pairs.add(primary + '-' + related)
    expect(after).toEqual(lines.map((n) => ({ 6: 9, 7: 7, 8: 8, 9: 6 })[n as 6 | 7 | 8 | 9]))
    expect(focus.length).toBe([0, 1, 2, 0, 2, 1, 0][moving.length])
    if (focus.length === 2) expect(focus[0] > focus[1]).toBe(moving.length === 2)
    expect(special).toBe(lines.every((n) => n === 9) || lines.every((n) => n === 6))
  }
  expect(pairs.size).toBe(4096)
  expect(readCast([9, 8, 8, 8, 8, 8])).toMatchObject({ primary: 24, related: 2, focus: [0] })
  expect(readCast([6, 6, 6, 6, 8, 8])).toMatchObject({ focus: [4, 5], useRelated: true })
})
test('백업에 조언은 넣지 않고 점괘·메모를 복원하고 잘못된 값을 거절한다', () => {
  const day = '2026-12-29'
  const reading = {
    question: '새해 계획',
    topic: '종합' as const,
    lines: [6, 7, 8, 9, 6, 7],
    note: '한 걸음',
  }
  const data = appendLog(emptyDiary(), day, [{ text: '계획', bullet: 'oracle', reading }])
  const json = serializeDiary(data)
  expect(json).not.toContain('advice')
  const copy = readBackup(json)
  expect(copy).toEqual(data)
  copy.entries[day].words[0].reading!.note = '다음 걸음'
  expect(compareDiaries(data, copy).entries.conflicts).toEqual([day])
  for (const bad of [
    [6, 7],
    [6, 7, 8, 9, 7, 10],
    [7, 7, 7, 7, 7, '7'],
  ]) {
    expect(() => readBackup(json.replace('[6,7,8,9,6,7]', JSON.stringify(bad)))).toThrow()
  }
  expect(() => readBackup(json.replace('종합', '운세'))).toThrow()
})
