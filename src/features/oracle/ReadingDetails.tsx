import { ArrowRight } from 'lucide-react'
import { DeferredDetails } from '../../ui/DeferredDetails'
import { Diagram } from './Diagram'
import type { interpret } from './interpret'

type Result = ReturnType<typeof interpret>

function Passages({ result }: { result: Result }) {
  const { first, second, main, moving, selected, special } = result
  return (
    <>
      <p className="oracle-rule">{result.rule} ‘중심’으로 표시한 대목부터 읽어 보세요.</p>
      {[first, ...(moving.length ? [second] : [])].map((item) => (
        <div key={item.name}>
          <h3>
            {item === first ? '본괘' : '지괘'} · {item.name} · {item.meaning}
          </h3>
          <div className="oracle-passage">
            <b>괘사{!selected.length && (item === main || moving.length === 3) && ' · 중심'}</b>
            <p lang="zh-Hant">{item.judgment}</p>
            <p>{item.translation}</p>
            <p className="oracle-tip">일상에서 · {item.advice[0]}</p>
          </div>
          {item.lines.slice(0, special && item === first ? 7 : 6).map(({ original, gloss, tip }, i) => (
            <div key={original} className="oracle-passage">
              <b>
                {i === 6 ? (item === first && result.primary === 1 ? '용구' : '용육') : i + 1 + '효'}
                {moving.includes(i) && item === first && ' · 변효'}
                {item === main && selected.includes(i) && (i === selected[0] ? ' · 중심' : ' · 함께 읽기')}
              </b>
              <p lang="zh-Hant">{original}</p>
              <p>{gloss}</p>
              <p className="oracle-tip">일상에서 · {tip}</p>
            </div>
          ))}
        </div>
      ))}
      <small>
        《주역》 경문 · 위키문헌 수록본. 원문 아래는 짧은 의역이고, ‘일상에서’는 오늘의 상황에 비춰 쓴
        조언이에요. 읽을 대목은 주희의 변점법을 따릅니다.
      </small>
    </>
  )
}

export function ReadingDetails({
  lines,
  result,
  animate,
}: {
  lines: number[]
  result: Result
  animate: boolean
}) {
  const { first, second, primary, related, moving, after, rule } = result
  return (
    <div className="oracle-details">
      <DeferredDetails summary="괘와 변효 자세히 보기">
        {() => (
          <>
            <p>아래부터 한 줄씩 읽어요. 이어진 줄은 양, 가운데가 끊긴 줄은 음이에요.</p>
            <div className="oracle-pair">
              <div>
                본괘 · 지금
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
                    지괘 · 변화 후
                    <Diagram lines={after} mark={false} animate={animate} />
                    <strong>
                      {related}. {second.name}
                    </strong>
                    {second.hanja} · {second.meaning}
                  </div>
                </>
              )}
            </div>
            <p>
              {moving.length
                ? '점이 찍힌 ' +
                  moving.map((i) => i + 1 + '효').join(', ') +
                  '에서 음과 양이 바뀌면 오른쪽 그림이 돼요.'
                : '바뀌는 줄이 없어 처음 그림 하나만 읽어요.'}
            </p>
            <p className="oracle-rule">
              동전의 합은 아래부터 {lines.join(' · ')}입니다. 6은 음에서 양으로, 9는 양에서 음으로 바뀌고 7과
              8은 그대로예요.
            </p>
            <p>{rule}</p>
          </>
        )}
      </DeferredDetails>
      <DeferredDetails summary="주역 원문과 해석">{() => <Passages result={result} />}</DeferredDetails>
      <DeferredDetails summary="주역 기초 용어">
        {() => (
          <dl>
            <dt>효와 괘</dt>
            <dd>
              동전 세 닢을 던져 얻은 한 줄이 효예요. 여섯 줄을 아래부터 쌓아 만든 그림이 괘예요. 모두 64가지가
              있어요.
            </dd>
            <dt>음과 양</dt>
            <dd>
              끊긴 줄인 음은 받아들이는 힘, 이어진 줄인 양은 뻗어 나가는 힘을 나타내요. 어느 쪽이든 상황에
              따라 쓰임이 달라요.
            </dd>
            <dt>본괘 · 변효 · 지괘</dt>
            <dd>
              처음 나온 그림이 본괘예요. 음양이 바뀌는 줄을 변효라고 해요. 그 줄을 바꿔 얻은 지괘는 앞으로
              가능한 방향을 생각할 단서예요.
            </dd>
            <dt>괘사와 효사</dt>
            <dd>
              그림 전체를 설명한 글이 괘사, 한 줄에 붙은 글이 효사예요. 아래에서 첫 줄이 1효, 맨 위가 6효예요.
              건과 곤에서 여섯 줄이 모두 바뀔 때는 각각 용구와 용육이라는 특별한 글을 읽어요.
            </dd>
            <dt>길 · 흉 · 무구</dt>
            <dd>
              길은 좋은 흐름, 흉은 조심할 흐름, 무구는 허물이 없다는 뜻이에요. 내 선택을 돌아볼 때 참고해
              보세요.
            </dd>
          </dl>
        )}
      </DeferredDetails>
    </div>
  )
}
