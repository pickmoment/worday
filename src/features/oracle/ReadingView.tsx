import { useEffect, useRef, useState } from 'react'
import { appendLog, logProblem } from '../../domain/bullets'
import { normalizeWord, putEntry } from '../../domain/diary'
import { TEXT_LIMIT } from '../../domain/limits'
import { topics, type Reading } from '../../domain/types'
import { interpret } from './interpret'
import { ReadingDetails } from './ReadingDetails'
import type { Props } from './Oracle'

export default function ReadingView(props: Props & { reading: Reading }) {
  const { reading, source } = props
  const { lines, topic, question } = reading
  const topicIndex = topics.indexOf(topic)
  const result = interpret(lines)
  const { first, second, main, moving, tips } = result
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.closest('dialog')?.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [])
  return (
    <>
      <h3 className="oracle-question" ref={heading} tabIndex={-1}>
        {question}
      </h3>
      <div className="oracle-guidance">
        <div className="oracle-overview">
          <p className="oracle-meta">
            {topic} 풀이 · {first.name}
          </p>
          <strong>{first.headline}</strong>
          <h3>오늘 할 수 있는 일</h3>
          <p>{main.action}</p>
        </div>
        <h3>지금의 상황</h3>
        <p>
          {first.scene} {topic !== '종합' && first.advice[topicIndex]}
        </p>
        {moving.length > 0 ? (
          <>
            <h3>변화의 실마리</h3>
            {tips.map((tip) => (
              <p key={tip}>{tip}</p>
            ))}
            <h3>
              앞으로의 방향 <span>{second.name}</span>
            </h3>
            <p>
              {second.scene} {topic !== '종합' && second.advice[topicIndex]}
            </p>
          </>
        ) : (
          <>
            <h3>앞으로의 방향</h3>
            <p>이번 점괘는 변화가 없어 지금 상황에 초점을 맞춰 읽어요. {first.advice[0]}</p>
          </>
        )}
        <h3>주의할 점</h3>
        <p>{main.caution}</p>
      </div>
      <ReadingDetails lines={lines} result={result} animate={!source?.reading} />
      <h3>나의 생각</h3>
      <p>{main.prompt}</p>
      <NoteEditor {...props} names={first.name + (moving.length ? ' → ' + second.name : '')} />
    </>
  )
}

function NoteEditor({
  source,
  draft,
  close,
  update,
  date,
  data,
  reading,
  names,
}: Props & { reading: Reading; names: string }) {
  const saved = source?.reading
  const entry = data.entries[date]
  const [note, setNote] = useState(saved?.note ?? '')
  const [problem, setProblem] = useState('')
  const value = normalizeWord(note)
  function save() {
    const result = { ...reading }
    if (value) result.note = value
    else delete result.note
    if (saved && source) {
      if (entry?.words.find((w) => w.id === source.id)?.reading !== saved) {
        setProblem('기록이 바뀌었어요. 다시 열어 주세요.')
        return
      }
      if (value !== (saved.note ?? ''))
        update((d) => {
          const page = d.entries[date]
          return putEntry(
            d,
            { ...page, words: page.words.map((w) => (w.id === source.id ? { ...w, reading: result } : w)) },
            Date.now(),
          )
        })
    } else {
      const title = Array.from(result.question.replace(/\s+/gu, ' ')).slice(0, 80).join('')
      const base = title + (title.length < result.question.length ? '…' : '') + ' · ' + names
      const texts = new Set(entry?.words.map((w) => w.text))
      let text = base
      for (let i = 2; texts.has(text); i++) text = base + ' (' + i + ')'
      const line = { text, bullet: 'oracle' as const, reading: result }
      const error = logProblem(data, date, [line])
      if (error) {
        setProblem(error)
        return
      }
      update(
        (d) => appendLog(d, date, [line]),
        !source && normalizeWord(draft) === reading.question ? { date, text: '' } : undefined,
      )
    }
    close()
  }

  return (
    <>
      {' '}
      <textarea
        aria-label="나의 생각"
        rows={3}
        maxLength={TEXT_LIMIT}
        placeholder="생각이나 그 뒤의 일을 적어 보세요."
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <small>풀이를 자신의 상황에 비추어 읽어 보세요. 건강이나 재정에 관한 결정은 전문가와 상의하세요.</small>
      {problem && <p role="alert">{problem}</p>}
      <div className="oracle-save">
        <button className="primary" onClick={save}>
          {!saved ? '일기에 남기기' : value === (saved.note ?? '') ? '확인' : '생각 저장'}
        </button>
      </div>
    </>
  )
}
