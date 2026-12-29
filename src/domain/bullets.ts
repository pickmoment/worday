import { isDateKey, monthKey } from './dates'
import { addWords, normalizeWord, putEntry } from './diary'
import { ENTRY_LIMIT, TEXT_LIMIT, WORD_LIMIT } from './limits'
import type { DiaryData, Word } from './types'

const glyphs: Record<NonNullable<Word['bullet']>, string> = {
  task: '•',
  event: '○',
  done: '×',
  migrated: '›',
  idea: '!',
  cancelled: '⊘',
  scheduled: '‹',
  oracle: '☯',
}

export function bulletGlyph(word: Word): string {
  return word.bullet === undefined ? '–' : glyphs[word.bullet]
}

export function displayWord(word: Word): string {
  const line = word.bullet === undefined ? word.text : `${bulletGlyph(word)} ${word.text}`
  return (word.important ? '★ ' : '') + (word.inspired && word.bullet !== 'idea' ? '! ' : '') + line
}

export type LogLine = Omit<Word, 'id'>
const shortcuts: Record<string, Word['bullet']> = {
  '-': undefined,
  '–': undefined,
  '•': 'task',
  '[]': 'task',
  '[ ]': 'task',
  '○': 'event',
  o: 'event',
  x: 'done',
  '×': 'done',
  '[x]': 'done',
  '!': 'idea',
}

// Drafts keep a Unicode line separator for an intentional break inside a bullet.
// Newlines in pasted lists still separate bullets. Both occupy one caret position.
export function draftText(draft: string) {
  return draft.replaceAll('\u2028', '\n')
}

export function changeDraft(previous: string, value: string, caret: number, lineBreak: boolean) {
  const before = draftText(previous)
  let start = 0
  const end = lineBreak ? caret - 1 : caret
  while (start < end && before[start] === value[start]) start++
  let tail = 0
  while (
    tail < value.length - caret &&
    tail < before.length - start &&
    before[before.length - 1 - tail] === value[value.length - 1 - tail]
  )
    tail++
  const insertion = value.slice(start, value.length - tail)
  return (
    previous.slice(0, start) +
    (lineBreak ? insertion.replaceAll('\n', '\u2028') : insertion) +
    previous.slice(before.length - tail)
  )
}

// A marker must be a separate token. Punctuation within a sentence stays intact.
export function parseLog(draft: string, fallback?: Word['bullet']): LogLine[] {
  return draft.split(/[\r\n]+/).flatMap((raw) => {
    let text = normalizeWord(draftText(raw))
    if (!text) return []
    const important = /^[*★][ \t]+/u.test(text)
    if (important) text = text.slice(1).trim()
    const marker = /^(\[ \]|\S+)[ \t]+(.+)$/su
    const mark = marker.exec(text)
    let bullet = fallback
    let inspired = false
    if (mark && Object.hasOwn(shortcuts, mark[1].toLowerCase())) {
      bullet = shortcuts[mark[1].toLowerCase()]
      text = mark[2]
      const kind = bullet === 'idea' && marker.exec(text)
      if (kind && kind[1] !== '!' && Object.hasOwn(shortcuts, kind[1].toLowerCase())) {
        inspired = true
        bullet = shortcuts[kind[1].toLowerCase()]
        text = kind[2]
      }
    }
    return [
      {
        text,
        ...(inspired ? { inspired: true } : {}),
        ...(bullet ? { bullet } : {}),
        ...(important ? { important: true } : {}),
      },
    ]
  })
}

export function logProblem(data: DiaryData, date: string, lines: LogLine[]) {
  const entry = data.entries[date]
  if (!isDateKey(date) || !lines.length) return '내용을 적어 주세요.'
  if (lines.some((l) => !l.text || l.text.length > TEXT_LIMIT || normalizeWord(l.text) !== l.text))
    return '한 항목은 ' + TEXT_LIMIT + '자까지 기록할 수 있어요.'
  if (
    (entry?.words.length ?? 0) + lines.length > WORD_LIMIT ||
    (!entry && Object.keys(data.entries).length >= ENTRY_LIMIT)
  )
    return '기록 가능한 개수를 넘었어요.'
  const seen = new Set(entry?.words.map((w) => w.text))
  for (const line of lines) {
    if (seen.has(line.text)) return '같은 내용이 있어요. 중복된 줄을 확인해 주세요.'
    seen.add(line.text)
  }
}

export function appendLog(data: DiaryData, date: string, lines: LogLine[], now = Date.now()): DiaryData {
  if (logProblem(data, date, lines)) return data
  const entry = data.entries[date] ?? { date, words: [] }
  const words = entry.words.concat(lines.map((line) => ({ ...line, id: crypto.randomUUID() })))
  return putEntry(data, { ...entry, updatedAt: now, words }, now)
}

function toggleWordFlag(
  data: DiaryData,
  date: string,
  id: string,
  flag: 'important' | 'inspired',
): DiaryData {
  const entry = data.entries[date]
  if (!entry?.words.some((w) => w.id === id)) return data
  const words = entry.words.map((w) => {
    if (w.id !== id) return w
    const next = { ...w }
    if (flag === 'inspired' && next.bullet === 'idea') {
      delete next.bullet
      delete next.inspired
    } else if (next[flag]) delete next[flag]
    else next[flag] = true
    return next
  })
  return putEntry(data, { ...entry, words }, Date.now())
}

export function toggleImportant(data: DiaryData, date: string, id: string): DiaryData {
  return toggleWordFlag(data, date, id, 'important')
}

export function toggleInspiration(data: DiaryData, date: string, id: string): DiaryData {
  return toggleWordFlag(data, date, id, 'inspired')
}

export function addLog(
  data: DiaryData,
  date: string,
  texts: readonly string[],
  bullet: Word['bullet'],
  now = Date.now(),
): DiaryData {
  return addWords(data, date, texts, now, bullet)
}

export function setBullet(
  data: DiaryData,
  date: string,
  id: string,
  bullet: Word['bullet'],
  now = Date.now(),
): DiaryData {
  const entry = data.entries[date]
  const word = entry?.words.find((item) => item.id === id)
  if (!word || word.reading || word.bullet === bullet || bullet === 'scheduled' || bullet === 'oracle')
    return data
  const updated = { ...word }
  if (word.bullet === 'idea') updated.inspired = true
  if (bullet === 'idea') delete updated.inspired
  delete updated.scheduledFor
  if (bullet === undefined) delete updated.bullet
  else updated.bullet = bullet
  return putEntry(data, { ...entry, words: entry.words.map((item) => (item === word ? updated : item)) }, now)
}

export function toggleTask(data: DiaryData, date: string, id: string, now = Date.now()): DiaryData {
  const bullet = data.entries[date]?.words.find((item) => item.id === id)?.bullet
  if (bullet !== 'task' && bullet !== 'done') return data
  return setBullet(data, date, id, bullet === 'task' ? 'done' : 'task', now)
}

// Resolve both ends by ID so a stale drag cannot move a different line.
export function moveLine(
  data: DiaryData,
  date: string,
  id: string,
  targetId: string,
  now = Date.now(),
): DiaryData {
  const entry = data.entries[date]
  if (!entry || id === targetId) return data
  const from = entry.words.findIndex((w) => w.id === id)
  const to = entry.words.findIndex((w) => w.id === targetId)
  if (from < 0 || to < 0) return data
  const words = entry.words.slice()
  const [line] = words.splice(from, 1)
  words.splice(to, 0, line)
  return putEntry(data, { ...entry, words }, now)
}

export function migrateTask(
  data: DiaryData,
  from: string,
  to: string,
  id: string,
  now = Date.now(),
): DiaryData {
  if (!isDateKey(from) || !isDateKey(to) || to <= from) return data
  const source = data.entries[from]
  const word = source?.words.find((item) => item.id === id)
  if (word?.bullet !== 'task' || word.moves === Number.MAX_SAFE_INTEGER) return data
  const { id: _id, ...line } = word
  const destinationMonth = monthKey(to)
  if (line.planMonth) {
    const duplicate =
      data.books[destinationMonth]?.plans.some((plan) => plan.text === word.text) ||
      Object.values(data.entries).some((entry) =>
        entry.words.some(
          (plan) => plan !== word && plan.planMonth === destinationMonth && plan.text === word.text,
        ),
      )
    if (duplicate) return data
    line.planMonth = destinationMonth
  }
  const next = appendLog(data, to, [{ ...line, moves: (word.moves ?? 0) + 1 }], now)
  if (next === data) return data
  const archive: Word = { ...word, bullet: 'migrated' }
  if (archive.planMonth === destinationMonth) delete archive.planMonth
  const words = source.words.map((item) => (item === word ? archive : item))
  return putEntry(next, { ...source, words }, now)
}
