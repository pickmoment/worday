import { expect, test } from 'vitest'
import { addWords, emptyDiary } from '../../domain/diary'
import { addPlan, assignPlan } from '../../domain/planner'
import { buildIndex, exactTagQuery, extractTags } from './collections'

test('extracts complete normalized hashtags without matching substrings', () => {
  expect(extractTags('#독서, (#독서모임) ' + '#독서'.normalize('NFD') + ' #Read_2 ＃read_2')).toEqual([
    '#독서',
    '#독서모임',
    '#read_2',
  ])
  expect(extractTags('C#교재와 ## 기호 # 끝')).toEqual([])
  expect(exactTagQuery(' ＃READ_2 ')).toBe('#read_2')
  expect(exactTagQuery('#독서 모임')).toBeUndefined()
})

test('collections count each dated or undated row once, including future assignments', () => {
  const current = addWords(emptyDiary(), '2026-12-28', ['기록 #독서 #독서', '공지 #독서모임'])
  const future = addPlan(current, '2027-03', '모임 준비 #독서')
  const assigned = assignPlan(future, '2027-03', future.books['2027-03'].plans[0].id, '2027-03-05')
  const withPlan = addPlan(assigned, '2027-03', '다른 책 #독서')
  const index = buildIndex(withPlan.entries, withPlan.books)

  expect(index.collections).toEqual([
    { tag: '#독서', count: 3 },
    { tag: '#독서모임', count: 1 },
  ])
  expect(
    index.rows
      .filter((row) => row.tags.includes('#독서'))
      .map(({ kind, date, word }) => [kind, date, word.text]),
  ).toEqual([
    ['day', '2027-03-05', '모임 준비 #독서'],
    ['month', '2027-03', '다른 책 #독서'],
    ['day', '2026-12-28', '기록 #독서 #독서'],
  ])
})

test('주역의 제목과 질문에서 태그를 한 번만 세고 분야와 생각도 검색한다', () => {
  const date = '2026-12-29'
  const word = {
    id: '1',
    text: '오늘 #운동',
    bullet: 'oracle' as const,
    reading: {
      question: '오늘 #운동',
      topic: '건강' as const,
      lines: [7, 8, 7, 8, 7, 8],
      note: '20 MIN #기록',
    },
  }
  const { rows, collections } = buildIndex({ [date]: { date, words: [word], updatedAt: 0 } }, {})
  expect(collections).toContainEqual({ tag: '#운동', count: 1 })
  expect(rows[0].tags).toContain('#기록')
  expect(rows[0].searchText).toContain('건강')
  expect(rows[0].searchText).toContain('20 min')
})
