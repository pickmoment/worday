import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Diagram } from './Diagram'
import { interpret } from './interpret'
import './guide.css'

const chapters = ['첫걸음', '괘 그림', '동전', '풀이 예시']
const question = '쉬었던 공부를 다시 시작하려면 무엇부터 할까?'

// Each trigram lists its lines from bottom to top, like a cast.
const trigrams: [string, string, number[]][] = [
  ['건', '하늘', [7, 7, 7]],
  ['곤', '땅', [8, 8, 8]],
  ['진', '우레', [7, 8, 8]],
  ['손', '바람', [8, 7, 7]],
  ['감', '물', [8, 7, 8]],
  ['리', '불', [7, 8, 7]],
  ['간', '산', [8, 8, 7]],
  ['태', '연못', [7, 7, 8]],
]

function Basics() {
  return (
    <>
      <h3>주역은 어떤 책인가요?</h3>
      <p>
        《주역》은 고대 중국에서 점을 치는 데 쓰인 책이에요. 계절에 따라 씨를 뿌리거나 거두듯, 상황이 달라지면
        알맞은 행동도 달라진다고 봐요.
      </p>
      <h3>두 가지 선으로 시작해요</h3>
      <div className="oracle-pair guide-lines">
        <div>
          <Diagram rows={1} lines={[7]} />
          <strong>양 · 이어진 선</strong>밖으로 뻗는 힘
        </div>
        <div>
          <Diagram rows={1} lines={[8]} />
          <strong>음 · 끊어진 선</strong>안으로 품는 힘
        </div>
      </div>
      <p>
        한 줄을 <b>효</b>라고 해요. 새싹이 땅을 뚫고 올라올 때는 양을, 흙이 씨앗을 품을 때는 음을 떠올려
        보세요. 자라려면 두 힘이 모두 필요해요.
      </p>
      <h3>어떻게 물어볼까요?</h3>
      <p>‘이번엔 잘될까?’에서 한 걸음 더 나아가 내가 할 수 있는 일을 물어보세요.</p>
      <p className="guide-question">{question}</p>
      <p className="oracle-rule">이 질문으로 끝까지 함께 읽어 볼게요. 연습은 일기에 저장되지 않아요.</p>
    </>
  )
}

function Trigrams() {
  return (
    <>
      <h3>세 줄로 그리는 팔괘</h3>
      <p>
        선을 쌓아 만든 그림을 <b>괘</b>라고 해요. 세 줄이면 여덟 가지 <b>팔괘</b>가 돼요. 그림마다 자연에서
        따온 상징이 있어요.
      </p>
      <div className="guide-trigrams">
        {trigrams.map(([name, symbol, lines]) => (
          <div key={name}>
            <Diagram rows={3} lines={lines} />
            <strong>{name}</strong>
            <small>{symbol}</small>
          </div>
        ))}
      </div>
      <h3>두 그림을 포개면 64괘가 돼요</h3>
      <p>
        위아래에 팔괘를 하나씩 놓으면 총 64가지 그림을 만들 수 있어요. 여섯 줄은 맨 아래부터 1효, 2효 순서로
        세어요.
      </p>
      <div className="guide-stack">
        <Diagram lines={[7, 8, 8, 8, 8, 8]} />
        <div>
          <span>위 세 줄 · 곤 (땅)</span>
          <span>아래 세 줄 · 진 (우레)</span>
        </div>
      </div>
      <p>
        위에 땅(지), 아래에 우레(뢰)가 있어요. 맨 아래에 양 한 줄이 돌아온다(복)는 뜻을 더해 <b>지뢰복</b>
        이라고 읽어요.
      </p>
    </>
  )
}

function practice(total: number) {
  const lines = [total, 8, 8, 8, 8, 8]
  return { lines, ...interpret(lines) }
}

function CoinLesson({ total, choose }: { total: number; choose: (value: number) => void }) {
  const { lines, first, second, moving, after } = practice(total)
  const changes = moving.length > 0
  return (
    <>
      <h3>동전 세 닢으로 한 줄을 그려요</h3>
      <p>
        동전 한 면은 2점, 다른 면은 3점이에요. 세 닢을 함께 던져 합을 구하고, 이 과정을 여섯 번 반복해
        아래부터 쌓아요.
      </p>
      <h3>첫 번째 합을 바꿔 보세요</h3>
      <p className="oracle-rule">연습에서는 위 다섯 줄을 모두 8로 고정했어요.</p>
      <div className="oracle-options" role="group" aria-label="첫 번째 동전 합">
        {[6, 7, 8, 9].map((n) => (
          <button key={n} aria-pressed={total === n} onClick={() => choose(n)}>
            {n}점
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <p className="oracle-meta">
          {['2 + 2 + 2', '2 + 2 + 3', '2 + 3 + 3', '3 + 3 + 3'][total - 6]} = {total}점 ·{' '}
          {total % 2 ? '양' : '음'}
          {changes ? ' (변효)' : ' (그대로)'}
        </p>
        <div className="oracle-pair">
          <div>
            본괘
            <Diagram lines={lines} />
            <strong>{first.name}</strong>
          </div>
          {changes && (
            <>
              <ArrowRight size={18} aria-hidden />
              <div>
                지괘
                <Diagram lines={after} mark={false} />
                <strong>{second.name}</strong>
              </div>
            </>
          )}
        </div>
        <p>
          {changes
            ? '점이 찍힌 맨 아래 줄이 ' + (total === 9 ? '양에서 음으로' : '음에서 양으로') + ' 바뀌어요.'
            : '여섯 줄이 모두 그대로라 처음 그림만 읽어요.'}
        </p>
      </div>
      <p>
        처음 얻은 그림은 <b>본괘</b>예요. 6과 9는 음양이 바뀌는 줄인 <b>변효</b>예요. 7과 8은 그대로 둬요.
        변효를 뒤집어 얻은 <b>지괘</b>는 앞으로 가능한 방향을 보여 줘요.
      </p>
    </>
  )
}

const examples = [
  '읽을 때마다 눈이 피곤했다면, 다시 시작하기 전에 조명과 글자 크기부터 조절해 볼 수 있어요.',
  '마지막으로 이해한 단원으로 돌아가 한 문제만 풀어 볼 수 있어요.',
  '함께 공부하는 사람의 설명을 듣고 내 말로 요약해 볼 수 있어요.',
  '계획이 너무 벅차서 그만뒀다면, 오늘은 익숙한 책을 5분만 읽어 볼 수 있어요.',
]

function Example({ total }: { total: number }) {
  const { first, second, moving, tips } = practice(total)
  const changes = moving.length > 0
  return (
    <>
      <h3>내 질문에 비춰 읽어 봐요</h3>
      <p className="guide-question">{question}</p>
      <p className="oracle-meta">
        연습 · 첫 줄 {total}점 · {first.name}
        {changes && ' → ' + second.name}
      </p>
      <p>
        그림 전체에 붙은 글을 <b>괘사</b>, 각 줄에 붙은 글을 <b>효사</b>라고 해요.{' '}
        {changes
          ? '이번에는 맨 아래 한 줄만 바뀌어서 본괘의 첫 효사를 읽어요.'
          : '이번에는 바뀌는 줄이 없어 본괘의 괘사를 읽어요.'}
      </p>
      <div className="oracle-passage">
        <b>
          {first.name} · {changes ? '1효' : '괘사'} 의역
        </b>
        <p>{changes ? first.lines[0].gloss : first.translation}</p>
        <p className="oracle-tip">일상에서 · {changes ? tips[0] : first.advice[0]}</p>
      </div>
      <h3>공부에 적용한다면</h3>
      <p>{examples[total - 6]}</p>
      {changes && (
        <p>
          다음 방향을 보여 주는 {second.name}의 주제는 ‘{second.meaning}’이에요.{' '}
          {total === 9
            ? '처음부터 진도를 재촉하지 않고 내 속도를 받아들이는 거예요.'
            : '불편을 줄이고 나서 쉬기 전에 보던 단원으로 돌아가 보세요.'}
        </p>
      )}
      <p className="oracle-rule">
        길은 좋은 흐름, 흉은 주의할 흐름, 무구는 허물이 없다는 뜻이에요. 점괘로 미래가 정해지지는 않아요. 실제
        상황에 맞는 조언을 골라 보세요.
      </p>
      <div className="oracle-details">
        <details>
          <summary>변효가 여러 개면 어디를 읽나요?</summary>
          <p>Worday는 주희의 변점법을 따라 읽을 대목을 골라요.</p>
          <dl>
            <dt>두 줄</dt>
            <dd>본괘에서 바뀌는 두 줄을 읽고 위쪽 줄에 더 무게를 둬요.</dd>
            <dt>세 줄</dt>
            <dd>본괘와 지괘의 괘사를 함께 읽어요.</dd>
            <dt>네 줄 또는 다섯 줄</dt>
            <dd>지괘에서 바뀌지 않은 자리를 읽어요. 두 자리라면 아래쪽이 중심이에요.</dd>
            <dt>여섯 줄</dt>
            <dd>
              지괘의 괘사를 읽어요. 처음에 모두 양이면 건의 용구, 모두 음이면 곤의 용육이라는 특별한 글을
              읽어요.
            </dd>
          </dl>
        </details>
      </div>
    </>
  )
}

export default function OracleGuide({ close }: { close: () => void }) {
  const [page, setPage] = useState(0)
  const [total, choose] = useState(9)
  const nav = useRef<HTMLDivElement>(null)
  function go(index: number) {
    setPage(index)
    nav.current?.querySelectorAll('button')[index].focus({ preventScroll: true })
    nav.current?.closest('dialog')?.scrollTo(0, 0)
  }
  return (
    <div className="oracle-sheet oracle-guide">
      <div className="guide-chapters" role="group" aria-label="주역 기초 목차" ref={nav}>
        {chapters.map((label, i) => (
          <button key={label} aria-pressed={i === page} onClick={() => go(i)}>
            {label}
          </button>
        ))}
      </div>
      {page === 0 && <Basics />}
      {page === 1 && <Trigrams />}
      {page === 2 && <CoinLesson total={total} choose={choose} />}
      {page === 3 && <Example total={total} />}
      <div className="guide-steps">
        {page > 0 && (
          <button onClick={() => go(page - 1)}>
            <ArrowLeft size={16} aria-hidden />
            이전
          </button>
        )}
        {page < chapters.length - 1 ? (
          <button className="primary" onClick={() => go(page + 1)}>
            다음 · {chapters[page + 1]} <ArrowRight size={16} aria-hidden />
          </button>
        ) : (
          <button className="primary" onClick={close}>
            돌아가기
          </button>
        )}
      </div>
    </div>
  )
}
