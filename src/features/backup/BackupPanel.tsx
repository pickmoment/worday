import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import type { DiaryData } from '../../domain/types'
import CloudPanel from './CloudPanel'
import RestoreReview from './RestoreReview'
import { readBackup, serializeDiary } from './restore'
import type { CloudSync } from './useCloudSync'
import './backup.css'

export { clearBackupSession } from './session'

function saveFile(data: DiaryData) {
  const blob = new Blob([serializeDiary(data, true)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'worday-' + new Date().toISOString().replaceAll(':', '-') + '.json'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

interface Props {
  data: DiaryData
  restore: (data: DiaryData, expected?: DiaryData) => Promise<void>
  sync: CloudSync
}

export default function BackupPanel({ data, restore, sync }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<{ local: DiaryData; backup: DiaryData }>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  function review(next?: DiaryData) {
    setMessage('')
    setPreview(next ? { local: data, backup: next } : undefined)
  }

  async function openFile(file: File) {
    setBusy(true)
    setMessage('')
    try {
      review(readBackup(await file.text()))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '파일을 읽지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  async function apply(next: DiaryData) {
    setBusy(true)
    try {
      await restore(next, data)
      setPreview(undefined)
      setMessage('선택한 기록을 복원했어요.')
    } catch {
      setMessage('복원하지 못했어요. 저장 공간과 파일 내용을 확인하고 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="wb" aria-label="백업과 복원">
      <h3>백업과 복원</h3>
      {preview && preview.local !== data && !busy && (
        <div className="wb-box">
          <p role="status">기기의 기록이나 설정이 바뀌었어요. 다시 비교해 주세요.</p>
          <div className="wb-actions">
            <button type="button" onClick={() => review()}>
              취소
            </button>
            <button type="button" onClick={() => review(preview.backup)}>
              다시 비교하기
            </button>
          </div>
        </div>
      )}
      {preview && (preview.local === data || busy) && (
        <RestoreReview {...preview} busy={busy} cancel={() => review()} apply={apply} />
      )}
      {!preview && (
        <>
          <p>JSON 파일에는 일기와 월간 노트, 목표, 설정이 암호화 없이 담겨요. 안전한 곳에 보관해 주세요.</p>
          <div className="wb-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMessage('')
                try {
                  saveFile(data)
                } catch {
                  setMessage('파일을 저장하지 못했어요. 다시 시도해 주세요.')
                }
              }}
            >
              <Download size={17} aria-hidden />
              파일로 저장
            </button>
            <button type="button" disabled={busy} onClick={() => input.current?.click()}>
              <Upload size={17} aria-hidden />
              불러오기
            </button>
          </div>
          <input
            ref={input}
            type="file"
            hidden
            accept=".json,application/json"
            aria-label="백업 파일 선택"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void openFile(file)
            }}
          />
        </>
      )}
      {message && <p role="status">{message}</p>}
      {!preview && <CloudPanel data={data} review={review} sync={sync} />}
    </section>
  )
}
