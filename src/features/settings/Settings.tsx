import { useState } from 'react'
import {
  Check,
  ChevronDown,
  Monitor,
  Moon,
  Smartphone,
  Sun,
  Trash2,
  Pencil,
  PenTool,
  VolumeX,
} from 'lucide-react'
import { useWritingSound } from '../../ui/useWritingSound'
import type { DiaryData, ViewProps } from '../../domain/types'
import BackupPanel, { clearBackupSession } from '../backup/BackupPanel'
import type { CloudSync } from '../backup/useCloudSync'
import './settings.css'

interface Props extends Pick<ViewProps, 'data' | 'update'> {
  restore: (data: DiaryData, expected?: DiaryData) => Promise<void>
  sync: CloudSync
  clear: () => Promise<void>
  close: () => void
}

const sounds = [
  ['pencil', '연필', Pencil],
  ['fountain', '만년필', PenTool],
  ['off', '무음', VolumeX],
] as const

const themes = [
  ['system', '기기 설정', Monitor],
  ['light', '밝게', Sun],
  ['dark', '어둡게', Moon],
] as const

export default function Settings({ data, update, restore, sync, clear, close }: Props) {
  const [deleting, setDeleting] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const { theme, writingSound = 'pencil' } = data.settings
  const preview = useWritingSound()

  async function removeData() {
    if (!confirmed || busy) return
    setBusy(true)
    setFailed(false)
    try {
      await clear()
      clearBackupSession()
      close()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  if (deleting)
    return (
      <section className="wd-settings wd-delete">
        <h3>이 브라우저의 기록을 모두 삭제할까요?</h3>
        <p>
          일기 {Object.keys(data.entries).length}개, 목표 {Object.keys(data.goals).length}개, 월간 계획과
          습관, 주간 회고, 작성 중인 초안과 설정을 지우고 클라우드 연결을 해제해요.
        </p>
        <p>파일로 저장했거나 클라우드에 보관한 백업은 그대로 남아요.</p>
        <label>
          <input
            type="checkbox"
            autoFocus
            checked={confirmed}
            disabled={busy}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          삭제 후 되돌릴 수 없음을 확인했어요.
        </label>
        <div>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setDeleting(false)
              setConfirmed(false)
              setFailed(false)
            }}
          >
            취소
          </button>
          <button type="button" disabled={!confirmed || busy} onClick={removeData}>
            {busy ? '삭제 중…' : '모두 삭제'}
          </button>
        </div>
        {failed && <p role="alert">삭제하지 못했어요. 저장 상태를 확인하고 다시 시도해 주세요.</p>}
      </section>
    )

  return (
    <div className="wd-settings">
      <section className="wd-preferences">
        <h3>화면 테마</h3>
        <div role="group" aria-label="화면 테마">
          {themes.map(([key, label, Icon]) => (
            <button
              type="button"
              key={key}
              aria-pressed={theme === key}
              onClick={() => {
                if (theme !== key)
                  update((current) => ({
                    ...current,
                    settings: { ...current.settings, theme: key },
                  }))
              }}
            >
              {theme === key ? <Check size={16} aria-hidden /> : <Icon size={16} aria-hidden />}
              {label}
            </button>
          ))}
        </div>
      </section>
      <section className="wd-preferences">
        <h3>필기음</h3>
        <div role="group" aria-label="필기음">
          {sounds.map(([key, label, Icon]) => (
            <button
              type="button"
              key={key}
              aria-pressed={writingSound === key}
              onClick={() => {
                preview(key, true)
                if (writingSound !== key)
                  update((current) => ({
                    ...current,
                    settings: { ...current.settings, writingSound: key },
                  }))
              }}
            >
              <Icon size={16} aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </section>
      <BackupPanel data={data} restore={restore} sync={sync} />
      <details className="wd-install">
        <summary>
          <Smartphone size={18} aria-hidden /> 설치와 오프라인 사용
          <ChevronDown size={18} aria-hidden />
        </summary>
        <p>
          <strong>iPhone · iPad</strong> Safari에서 공유 버튼을 누르고 ‘홈 화면에 추가’를 선택하세요.
        </p>
        <p>
          <strong>Android · 컴퓨터</strong> Chrome 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택하세요.
        </p>
        <p>
          처음에는 인터넷에 연결해 앱을 열어 주세요. 앱을 내려받은 뒤에는 오프라인에서도 일기를 쓰고 읽을 수
          있어요.
        </p>
        <p>브라우저 데이터를 지우면 일기도 사라질 수 있어요. 기기나 브라우저를 바꾸기 전에 백업해 주세요.</p>
      </details>
      <button type="button" className="wd-remove" onClick={() => setDeleting(true)}>
        <Trash2 size={16} aria-hidden /> 이 기기의 데이터 삭제
      </button>
    </div>
  )
}
