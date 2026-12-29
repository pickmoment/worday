import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BookOpen } from 'lucide-react'
import { Dialog } from '../../ui/Dialog'
import { normalizeWord } from '../../domain/diary'
import { TEXT_LIMIT } from '../../domain/limits'
import { topics, type Word, type Reading, type ViewProps, type Change } from '../../domain/types'
import { sum, toss } from './casting'
import { Diagram } from './Diagram'
import './oracle.css'

const ReadingView = lazy(() => import('./ReadingView'))
const OracleGuide = lazy(() => import('./OracleGuide'))

export type Props = Pick<ViewProps, 'date' | 'data'> & {
  source?: Word
  draft: string
  close: () => void
  update: (change: Change, draft?: { date: string; text: string }) => void
}

function OracleDialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const [studying, setStudying] = useState(false)
  const guideButton = useRef<HTMLButtonElement>(null)
  function back() {
    setStudying(false)
    // The first dialog is inert until the guide has closed.
    requestAnimationFrame(() => guideButton.current?.focus({ preventScroll: true }))
  }
  return (
    <>
      <Dialog
        title={title}
        close={close}
        action={
          <button
            ref={guideButton}
            className="oracle-guide-link"
            aria-haspopup="dialog"
            onClick={() => setStudying(true)}
          >
            <BookOpen size={16} aria-hidden />
            주역 기초
          </button>
        }
      >
        {children}
      </Dialog>
      {studying && (
        <Dialog title="주역 기초" close={back}>
          <Suspense fallback={<p role="status">설명을 열고 있어요…</p>}>
            <OracleGuide close={back} />
          </Suspense>
        </Dialog>
      )}
    </>
  )
}

function useChime() {
  const context = useRef<AudioContext | null>(null)
  useEffect(
    () => () => {
      if (context.current) void context.current.close().catch(() => {})
      context.current = null
    },
    [],
  )
  return () => {
    if (!window.AudioContext) return
    try {
      const audio = (context.current ??= new AudioContext())
      if (audio.state === 'suspended') void audio.resume().catch(() => {})
      for (const [index, freq] of [1240, 1690, 1420].entries()) {
        const start = audio.currentTime + index * 0.085
        const tone = audio.createOscillator()
        const gain = audio.createGain()
        tone.frequency.value = freq
        gain.gain.setValueAtTime(0.032, start)
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22)
        tone.connect(gain).connect(audio.destination)
        tone.start(start)
        tone.stop(start + 0.23)
      }
    } catch {
      /* Sound is optional. */
    }
  }
}

export default function Oracle(props: Props) {
  const { source, draft, close, date, data } = props
  const chime = useChime()
  const saved = source?.reading
  const entry = data.entries[date]
  const choices = useMemo(() => entry?.words.filter((w) => !w.reading) ?? [], [entry])
  const options = useMemo(
    () =>
      choices.map((w) => (
        <option key={w.id} value={w.id}>
          {w.text}
        </option>
      )),
    [choices],
  )
  const [question, setQuestion] = useState(
    saved?.question ?? source?.text ?? (draft.length <= TEXT_LIMIT ? draft : ''),
  )
  const [topic, setTopic] = useState<Reading['topic']>(saved?.topic ?? '종합')
  const [manual, setManual] = useState(false)
  const [rounds, setRounds] = useState<number[][]>([])
  const [reading, setReading] = useState(saved)
  const clean = normalizeWord(question)
  const finish = (casts: number[][]) => setReading({ question: clean, topic, lines: casts.map(sum) })
  function cast() {
    if (!clean || clean.length > TEXT_LIMIT) return
    if (data.settings.writingSound !== 'off') chime()
    if (manual) setRounds([...rounds, toss()])
    else finish(Array.from({ length: 6 }, toss))
  }

  const last = rounds.at(-1)
  return (
    <OracleDialog title={reading ? '주역 점괘' : '주역에 묻기'} close={close}>
      <div className="oracle-sheet">
        {reading ? (
          <Suspense fallback={<p role="status">점괘를 읽고 있어요…</p>}>
            <ReadingView {...props} reading={reading} />
          </Suspense>
        ) : (
          <>
            {!last ? (
              <>
                <h3>무엇을 묻고 싶으신가요?</h3>
                {choices.length > 0 && (
                  <select
                    aria-label="일기 항목 선택"
                    value={choices.find((w) => w.text === question)?.id ?? ''}
                    onChange={(e) => setQuestion(choices.find((w) => w.id === e.target.value)?.text ?? '')}
                  >
                    <option value="">직접 입력하거나 일기에서 선택</option>
                    {options}
                  </select>
                )}
                <textarea
                  aria-label="주역 질문"
                  value={question}
                  rows={2}
                  maxLength={TEXT_LIMIT}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="예) 새 일을 시작할 때 무엇을 살필까?"
                />
                <h3>질문 분야</h3>
                <div className="oracle-options" role="group" aria-label="질문 분야">
                  {topics.map((t) => (
                    <button key={t} aria-pressed={t === topic} onClick={() => setTopic(t)}>
                      {t}
                    </button>
                  ))}
                </div>
                <h3>점치는 방식</h3>
                <div className="oracle-options mode">
                  {['간편 점치기', '직접 던지기'].map((mode, i) => (
                    <button key={mode} aria-pressed={manual === !!i} onClick={() => setManual(!!i)}>
                      {mode}
                    </button>
                  ))}
                </div>
                <p className="oracle-rule">
                  {manual
                    ? '동전 세 닢을 여섯 번 던져요. 던질 때마다 아래에서부터 한 줄씩 쌓여요.'
                    : '동전 세 닢을 여섯 번 던지는 과정을 한 번에 진행해요.'}{' '}
                  선택한 분야와 점괘에 맞춰 준비된 풀이를 보여 드려요.
                </p>
              </>
            ) : (
              <>
                <h3 className="oracle-question">{clean}</h3>
                <div className="oracle-pair">
                  <Diagram lines={rounds.map(sum)} />
                </div>
                <div className="oracle-coins" key={rounds.length}>
                  {last.map((n, i) => (
                    <span key={i}>{n === 2 ? '음' : '양'}</span>
                  ))}
                </div>
                <p className="oracle-meta" role="status">
                  {rounds.length} / 6　{last.join(' + ')} = {sum(last)} ·{' '}
                  {
                    ['끊긴 줄 → 이어진 줄', '이어진 줄 유지', '끊긴 줄 유지', '이어진 줄 → 끊긴 줄'][
                      sum(last) - 6
                    ]
                  }
                </p>
                <p className="oracle-rule">
                  음은 2점, 양은 3점이에요. 합이 6이나 9면 줄 옆에 점이 찍혀요. 결과를 볼 때 이 줄의 모양이
                  바뀌어요.
                </p>
              </>
            )}
            <button
              className="primary"
              disabled={!clean}
              onClick={() => (rounds.length === 6 ? finish(rounds) : cast())}
            >
              {rounds.length === 6
                ? '결과 보기'
                : manual
                  ? '동전 던지기 · ' + (rounds.length + 1) + '/6'
                  : '점치기'}
            </button>
          </>
        )}
      </div>
    </OracleDialog>
  )
}
