import { useEffect, useState } from 'react'
import type { Cloud } from './cloud'
import { recordText } from './RestoreReview'
import type { SyncConflict } from './sync'
import type { Side, SyncChoice } from './syncMerge'
import type { CloudSync } from './useCloudSync'

function SyncReview({ conflict, sync }: { conflict: SyncConflict; sync: CloudSync }) {
  const [choices, setChoices] = useState(new Map<string, Side>())
  const [whole, setWhole] = useState<Side>()
  useEffect(() => {
    setChoices(new Map())
    setWhole(undefined)
  }, [conflict])
  const { differences, conflicts, resolve } = conflict.merge
  const complete = conflicts.every(({ key }) => choices.has(key))
  const invalid = complete && !resolve(choices)
  const showWhole = invalid || !!whole
  const left = conflict.local ? '이 기기' : '클라우드 사본 1'
  const right = conflict.local ? '클라우드' : '클라우드 사본 2'

  function save(choice: SyncChoice) {
    void sync.run({ conflict, choice })
  }

  return (
    <div className="wb-box">
      <strong>동기화 충돌</strong>
      <p>양쪽 기록을 비교하고 동기화할 내용을 선택해 주세요.</p>
      {showWhole && (
        <p>현재 선택으로는 연결된 기록을 함께 저장할 수 없어요. 두 사본 중 하나를 고를 수 있어요.</p>
      )}
      {(showWhole ? differences : conflicts).map((row) => (
        <div className="wb-choice" key={row.key}>
          <strong>{row.title}</strong>
          <div className="wb-pair">
            {(['left', 'right'] as const).map((side) => (
              <div key={side}>
                <b>{side === 'left' ? left : right}</b>
                {recordText(row[side])}
                {conflicts.includes(row) && (
                  <label>
                    <input
                      type="radio"
                      name={'sync-' + row.key}
                      checked={choices.get(row.key) === side}
                      disabled={sync.busy}
                      onChange={() => {
                        setWhole(undefined)
                        setChoices((old) => new Map(old).set(row.key, side))
                      }}
                    />
                    이 기록 선택
                  </label>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
      {showWhole && (
        <div role="group" aria-label="사본 전체 선택" className="wb-actions">
          <button
            type="button"
            aria-pressed={whole === 'left'}
            disabled={sync.busy}
            onClick={() => setWhole('left')}
          >
            {left} 전체 선택
          </button>
          <button
            type="button"
            aria-pressed={whole === 'right'}
            disabled={sync.busy}
            onClick={() => setWhole('right')}
          >
            {right} 전체 선택
          </button>
        </div>
      )}
      <button
        type="button"
        className="wb-primary"
        disabled={sync.busy || (!whole && (!complete || invalid))}
        onClick={() => save(whole ?? choices)}
      >
        선택한 내용으로 동기화
      </button>
    </div>
  )
}

export default function SyncControls({ cloud, sync }: { cloud: Cloud; sync: CloudSync }) {
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState('')
  return (
    <div className="wb-box">
      <strong>수동 동기화</strong>
      {!sync.unlocked && !opening && (
        <button type="button" onClick={() => setOpening(true)}>
          지금 동기화
        </button>
      )}
      {!sync.unlocked && opening && (
        <form
          className="wb-sync-form"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            const password = String(form.get('password'))
            if (password.trim().length < 8) {
              setError('동기화 암호는 8자 이상으로 입력해 주세요.')
              return
            }
            if (password !== form.get('confirm')) {
              setError('입력한 두 암호가 달라요.')
              return
            }
            setOpening(false)
            setError('')
            sync.unlockAndRun(cloud, password)
          }}
        >
          <p>다른 기기에서 같은 서비스 계정과 동기화 암호를 사용해 주세요.</p>
          <label>
            동기화 암호
            <input type="password" name="password" minLength={8} autoComplete="off" required />
          </label>
          <label>
            동기화 암호 확인
            <input type="password" name="confirm" minLength={8} autoComplete="off" required />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="wb-actions">
            <button
              type="button"
              onClick={() => {
                setOpening(false)
                setError('')
              }}
            >
              취소
            </button>
            <button type="submit" className="wb-primary">
              암호화해 동기화
            </button>
          </div>
        </form>
      )}
      {sync.unlocked && (
        <>
          {sync.conflict && <SyncReview conflict={sync.conflict} sync={sync} />}
          {sync.time && <p>마지막 동기화 {new Date(sync.time).toLocaleString('ko-KR')}</p>}
          <div className="wb-actions">
            <button type="button" disabled={sync.busy} onClick={() => void sync.run()}>
              지금 동기화
            </button>
            <button
              type="button"
              disabled={sync.busy}
              onClick={() => {
                sync.stop()
                setOpening(true)
              }}
            >
              암호 다시 입력
            </button>
          </div>
        </>
      )}
      {(sync.busy || sync.message) && <p role="status">{sync.busy ? '동기화 중…' : sync.message}</p>}
    </div>
  )
}
