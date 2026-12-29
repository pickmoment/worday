import { useEffect, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { DeferredDetails } from '../../ui/DeferredDetails'
import { appendLog, logProblem } from '../../domain/bullets'
import { normalizeWord, putEntry } from '../../domain/diary'
import { TEXT_LIMIT } from '../../domain/limits'
import { topics, type Reading } from '../../domain/types'
import { readCast } from './casting'
import { Diagram } from './Diagram'
import type { Props } from './Oracle'
import book from './book.json'

function Passage({ item }: { item: (typeof book)[number] }) {
  return (
    <div className="oracle-passage">
      <p lang="zh-Hant">{item.judgment}</p>
      <p>{item.translation}</p>
    </div>
  )
}

export default function ReadingView(props: Props & { reading: Reading }) {
  const { reading, source } = props
  const animate = !source?.reading
  const { lines, topic, question } = reading
  const { primary, related, after, moving, focus, rule, useRelated, special } = readCast(lines)
  const first = book[primary - 1],
    second = book[related - 1]
  const main = useRelated && !special ? second : first
  const passages = special ? [first.lines[6]] : focus.map((i) => main.lines[i])
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.closest('dialog')?.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [])
  return (
    <>
      <p className="oracle-meta">
        {topic} · {moving.length ? '변효 ' + moving.map((i) => i + 1 + '효').join(', ') : '변효 없음'}
      </p>
      <h3 className="oracle-question" ref={heading} tabIndex={-1}>
        {question}
      </h3>
      <div className="oracle-pair">
        <div>
          본괘
          <Diagram lines={lines} animate={animate} />
          <strong>
            {primary}. {first.name}
          </strong>
          {first.hanja} · {first.meaning}
        </div>
        {moving.length > 0 && (
          <>
            <ArrowRight size={18} aria-hidden />
            <div>
              지괘
              <Diagram lines={after} mark={false} animate={animate} />
              <strong>
                {related}. {second.name}
              </strong>
              {second.hanja} · {second.meaning}
            </div>
          </>
        )}
      </div>
      <div className="oracle-guidance">
        <h3>
          {topic} 풀이{main === second && primary !== related && ' · 지괘 중심'}
        </h3>
        <p>
          {main.advice[0]} {topic !== '종합' && main.advice[topics.indexOf(topic)]}
        </p>
        {moving.length > 0 && main === first && (
          <p className="oracle-next">
            지괘 · {second.name}　{second.advice[topics.indexOf(topic)]}
          </p>
        )}
        <p>{main.action}</p>
      </div>
      <h3>읽을 대목</h3>
      <p className="oracle-rule">{rule}</p>
      {passages.length ? (
        passages.map(({ original, gloss }, i) => (
          <div key={original} className="oracle-passage">
            <b>
              {main.name} · {special ? (primary === 1 ? '용구' : '용육') : focus[i] + 1 + '효'}
              {passages.length === 2 && i === 0 ? ' · 중심' : ''}
            </b>
            <p lang="zh-Hant">{original}</p>
            <p>{gloss}</p>
          </div>
        ))
      ) : (
        <>
          <Passage item={main} />
          {moving.length === 3 && <Passage item={second} />}
        </>
      )}
      <DeferredDetails summary="괘사와 여섯 효 살펴보기">
        {() => (
          <>
            <p className="oracle-rule">아래에서부터 {lines.join(' · ')}. 6과 9는 변효입니다.</p>
            {[first, ...(moving.length ? [second] : [])].map((item) => (
              <div key={item.name}>
                <h3>
                  {item.name} · {item.meaning}
                </h3>
                <Passage item={item} />
                {item.lines.slice(0, 6).map(({ original, gloss }, i) => (
                  <div key={original} className="oracle-passage">
                    <b>
                      {i + 1}효 {moving.includes(i) && item === first ? '· 변효' : ''}
                    </b>
                    <p lang="zh-Hant">{original}</p>
                    <p>{gloss}</p>
                  </div>
                ))}
              </div>
            ))}
            <small>
              《주역》 경문 · 위키문헌 수록본. 한국어는 짧은 의역이며, 읽을 대목은 주희의 변점법을 따릅니다.
            </small>
          </>
        )}
      </DeferredDetails>
      <h3>나의 생각</h3>
      <p>{main.prompt}</p>
      <NoteEditor {...props} names={first.name + (primary !== related ? ' → ' + second.name : '')} />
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
