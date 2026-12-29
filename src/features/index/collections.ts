import { normalizeWord } from '../../domain/diary'
import type { DiaryData, Word } from '../../domain/types'

const tagPattern = /(?:^|[^\p{L}\p{M}\p{N}_#＃])[#＃]([\p{L}\p{N}][\p{L}\p{M}\p{N}_]*)/gu
const exactTagPattern = /^[#＃]([\p{L}\p{N}][\p{L}\p{M}\p{N}_]*)$/u
const compareTags = new Intl.Collator('ko', { numeric: true })

export function extractTags(text: string): string[] {
  if (!text.includes('#') && !text.includes('＃')) return []
  const normalized = text.toLowerCase().normalize('NFC')
  return [...new Set(Array.from(normalized.matchAll(tagPattern), (match) => '#' + match[1]))]
}

export function exactTagQuery(text: string): string | undefined {
  const match = exactTagPattern.exec(normalizeWord(text).toLowerCase().normalize('NFC'))
  return match ? '#' + match[1] : undefined
}

export interface IndexRow {
  kind: 'day' | 'month'
  date: string
  word: Word
  tags: string[]
  searchText: string
}

export function buildIndex(entries: DiaryData['entries'], books: DiaryData['books']) {
  const rows: IndexRow[] = []
  const counts = new Map<string, number>()
  const dates = [...Object.keys(entries), ...Object.keys(books)].sort().reverse()
  for (const date of dates) {
    const entry = entries[date]
    for (const word of entry?.words ?? books[date].plans) {
      const reading = word.reading
      // A search input is single-line. Keep the field boundaries intact.
      const searchText = (
        reading ? [word.text, reading.question, reading.topic, reading.note].join('\n') : word.text
      ).toLowerCase()
      const tags = extractTags(searchText)
      rows.push({ date, word, tags, searchText, kind: entry ? 'day' : 'month' })
      for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }
  const collections = Array.from(counts, ([tag, count]) => ({ tag, count }))
  collections.sort((a, b) => b.count - a.count || compareTags.compare(a.tag, b.tag))
  return { rows, collections }
}
