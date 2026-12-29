import { useDeferredValue, useMemo, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { InkStar } from '../../ui/PriorityMark'
import { bulletGlyph } from '../../domain/bullets'
import { normalizeWord } from '../../domain/diary'
import type { DiaryData, Word } from '../../domain/types'
import { buildIndex, exactTagQuery } from './collections'
import './index.css'

const pageSize = 40
const filters: [label: string, includes: (word: Word, date: string, today: string) => boolean][] = [
  ['전체', () => true],
  ['미완료', (word) => word.bullet === 'task'],
  ['중요', (word) => !!word.important],
  ['영감', (word) => word.bullet === 'idea' || !!word.inspired],
  ['사건', (word) => word.bullet === 'event'],
  ['주역', (word) => !!word.reading],
  [
    '예정',
    (word, date, today) =>
      (word.bullet === 'task' || word.bullet === 'event') &&
      (date.length === 7 ? date >= today.slice(0, 7) : date > today),
  ],
]

export default function JournalIndex({
  data,
  today,
  jump,
  openMonth,
}: {
  data: DiaryData
  today: string
  jump: (date: string, id: string, keyboard: boolean) => void
  openMonth: (month: string) => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(0)
  const [collection, setCollection] = useState<string>()
  const [limit, setLimit] = useState(pageSize)
  const text = useDeferredValue(normalizeWord(query).toLowerCase())
  const { rows, collections } = useMemo(
    () => buildIndex(data.entries, data.books),
    [data.entries, data.books],
  )
  const activeTag = collection && collections.some(({ tag }) => tag === collection) ? collection : undefined
  const results = useMemo(() => {
    const includes = filters[filter][1]
    const queryTag = exactTagQuery(text)
    const matches = []
    for (const row of rows) {
      if (!includes(row.word, row.date, today) || (activeTag && !row.tags.includes(activeTag))) continue
      const match = queryTag
        ? row.tags.includes(queryTag)
        : row.date.includes(text) || row.searchText.includes(text)
      if (match) matches.push(row)
      if (matches.length > limit) break
    }
    return matches
  }, [activeTag, filter, limit, rows, text, today])

  return (
    <section className="journal-index">
      <label>
        <Search size={17} aria-hidden />
        <input
          autoFocus
          type="search"
          aria-label="기록 검색"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setLimit(pageSize)
          }}
        />
      </label>
      <div className="index-filters" role="group" aria-label="기록 필터">
        {filters.map(([name], index) => (
          <button
            type="button"
            key={name}
            aria-pressed={index === filter}
            onClick={() => {
              setFilter(index)
              setLimit(pageSize)
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {collections.length > 0 && (
        <section className="index-collections">
          <h3>태그 컬렉션</h3>
          <div className="index-tags" role="group" aria-label="태그 컬렉션">
            {collections.map(({ tag, count }) => (
              <button
                type="button"
                key={tag}
                aria-pressed={activeTag === tag}
                title={tag}
                onClick={() => {
                  setCollection(activeTag === tag ? undefined : tag)
                  setQuery('')
                  setLimit(pageSize)
                }}
              >
                <span>{tag}</span>
                <small aria-hidden>{count}</small>
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="index-list" key={JSON.stringify([filter, text, activeTag])}>
        {!results.length && (
          <p role="status">{rows.length ? '일치하는 기록 없음' : '아직 모아 볼 기록이 없어요.'}</p>
        )}
        {results.slice(0, limit).map(({ kind, word, date }) => (
          <button
            type="button"
            key={date + ':' + word.id}
            onClick={(event) => (kind === 'day' ? jump(date, word.id, event.detail === 0) : openMonth(date))}
          >
            <time dateTime={date}>
              {date.replaceAll('-', '.')}
              {kind === 'month' && <small>월 계획</small>}
            </time>
            <b aria-hidden>
              {word.important ? <InkStar /> : bulletGlyph(word)}
              {word.inspired && <small>!</small>}
            </b>
            <span>{word.text}</span>
            <ChevronRight size={15} aria-hidden />
          </button>
        ))}
        {results.length > limit && (
          <button
            type="button"
            className="more-results"
            onClick={() => setLimit((count) => count + pageSize)}
          >
            더 보기
          </button>
        )}
      </div>
    </section>
  )
}
