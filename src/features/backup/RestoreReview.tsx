import { useMemo, useState } from 'react'
import { displayWord } from '../../domain/bullets'
import type { DiaryData, Entry, Goal, MonthBook, Word } from '../../domain/types'
import { bookKey, compareDiaries, planRestore, type PlanLocation } from './restore'
import type { SyncRow } from './syncMerge'

function wordText(word: Word) {
  const details = [
    word.inspired && '영감',
    word.reading &&
      [word.reading.topic, word.reading.question, word.reading.lines.join(' '), word.reading.note]
        .filter(Boolean)
        .join(' · '),
    word.planMonth && word.planMonth + ' 계획',
    word.scheduledFor && word.scheduledFor + ' 예정',
    word.moves && word.moves + '회 이월',
  ].filter(Boolean)
  return displayWord(word) + (details.length ? ' (' + details.join(', ') + ')' : '')
}

function placementText({ page, word }: PlanLocation) {
  if ('plans' in page) return page.month + ' 미배정\n' + wordText(word)
  return (
    page.date +
    '\n' +
    wordText(word) +
    (page.pinnedId === word.id ? ' (대표)' : '') +
    (page.goalLink?.wordId === word.id ? ' (실천)' : '')
  )
}

function bookText(book: MonthBook) {
  return (
    [
      ...book.plans.map((plan) => '계획 · ' + wordText(plan)),
      ...book.habits.map(
        (habit) =>
          '습관 · ' +
          habit.text +
          ' (' +
          (habit.days.map((date) => Number(date.slice(-2)) + '일').join(', ') || '기록 없음') +
          ')',
      ),
      ...Object.keys(book.reflections)
        .sort()
        .map((week) => '주간 회고 · ' + week + '\n' + book.reflections[week]),
    ].join('\n') || '빈 월간 노트'
  )
}

function entryText(entry: Entry) {
  return entry.words
    .map(
      (word) =>
        wordText(word) +
        (entry.pinnedId === word.id ? ' (대표)' : '') +
        (entry.goalLink?.wordId === word.id ? ' (실천)' : ''),
    )
    .join(' · ')
}

function goalText(goal: Goal) {
  return [goal.value, goal.title, goal.action, goal.completed ? '이뤘어요' : '진행 중'].join(' · ')
}

function settingsText(settings: DiaryData['settings']) {
  const theme = { system: '기기 테마', dark: '어둡게', light: '밝게' }
  const sound = { off: '무음', pencil: '연필', fountain: '만년필' }
  return theme[settings.theme] + ' · ' + sound[settings.writingSound ?? 'pencil']
}

export function recordText(row?: SyncRow) {
  if (!row) return '기록 없음'
  if ('words' in row) return entryText(row)
  if ('plans' in row) return bookText(row)
  if ('title' in row) return goalText(row)
  return settingsText(row)
}

interface Props {
  local: DiaryData
  backup: DiaryData
  busy: boolean
  cancel: () => void
  apply: (data: DiaryData) => void
}

export default function RestoreReview({ local, backup, busy, apply, cancel }: Props) {
  const [selected, setSelected] = useState(new Set<string>())
  const [confirmed, setConfirmed] = useState(false)
  const { goals, entries, books, settings } = useMemo(() => compareDiaries(local, backup), [local, backup])
  const { data, detached, placements } = useMemo(
    () => planRestore(local, backup, selected),
    [local, backup, selected],
  )
  const addedEntries = entries.additions.filter((date) => data.entries[date]).length
  const addedBooks = books.additions.filter((month) => data.books[month]).length
  const changes =
    addedEntries + goals.additions.length + addedBooks > 0 ||
    selected.has('settings') ||
    goals.conflicts.some((key) => selected.has(key)) ||
    entries.conflicts.some((date) => selected.has(date)) ||
    books.conflicts.some((month) => selected.has(bookKey(month))) ||
    placements.some(({ key }) => selected.has(key))
  function toggle(key: string) {
    const next = new Set(selected)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setSelected(next)
    setConfirmed(false)
  }
  function choice(key: string, current: string, incoming: string, title = key) {
    return (
      <div className="wb-choice" key={key}>
        <strong>{title}</strong>
        <div className="wb-pair">
          <div>
            <b>기기</b>
            {current}
          </div>
          <div>
            <b>백업</b>
            {incoming}
          </div>
        </div>
        <label>
          <input type="checkbox" checked={selected.has(key)} disabled={busy} onChange={() => toggle(key)} />
          백업 내용으로 교체
        </label>
      </div>
    )
  }
  return (
    <div className="wb-box">
      <strong>복원 미리보기</strong>
      <p>
        일기　추가 {addedEntries} · 중복 {entries.duplicates} · 충돌 {entries.conflicts.length}
      </p>
      <p>
        목표　추가 {goals.additions.length} · 중복 {goals.duplicates} · 충돌 {goals.conflicts.length}
      </p>
      <p>
        월간 노트　추가 {addedBooks} · 중복 {books.duplicates} · 충돌 {books.conflicts.length}
      </p>
      {(entries.conflicts.length > 0 ||
        goals.conflicts.length > 0 ||
        books.conflicts.length > 0 ||
        settings) && <p>새 기록은 추가하고, 충돌한 기록과 설정은 선택한 항목만 교체해요.</p>}
      {books.conflicts.map((month) =>
        choice(
          bookKey(month),
          bookText(local.books[month]),
          bookText(backup.books[month]),
          month + ' 월간 노트',
        ),
      )}
      {goals.conflicts.map((key) =>
        choice(key, goalText(local.goals[key]), goalText(backup.goals[key]), key + ' 목표'),
      )}
      {entries.conflicts.map((key) =>
        choice(key, entryText(local.entries[key]), entryText(backup.entries[key])),
      )}
      {settings && choice('settings', settingsText(local.settings), settingsText(backup.settings), '설정')}
      {!!placements.length && (
        <>
          <p>같은 계획의 위치가 달라요. 선택한 쪽에만 계획과 연결 정보를 남겨요.</p>
          {placements.map((item) =>
            choice(item.key, placementText(item.current), placementText(item.backup), '계획 위치'),
          )}
        </>
      )}
      {!!detached.length && (
        <div className="wb-choice">
          <p>선택한 목표와 달라 실천 연결이 풀려요. 기록은 남아요.</p>
          <p>{detached.join(', ')}</p>
          <label>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            연결 해제 확인 ({detached.length}일)
          </label>
        </div>
      )}
      {!changes && <p>현재 선택으로 바뀌는 내용이 없어요.</p>}
      <div className="wb-actions">
        <button type="button" disabled={busy} onClick={cancel}>
          취소
        </button>
        <button
          type="button"
          className="wb-primary"
          disabled={busy || !changes || (!!detached.length && !confirmed)}
          onClick={() => apply(data)}
        >
          복원하기
        </button>
      </div>
    </div>
  )
}
