import { memo, useEffect, useRef, useState } from 'react'
import { CloudUpload, RefreshCw, Unplug } from 'lucide-react'
import type { DiaryData } from '../../domain/types'
import {
  AuthorizationExpired,
  backupName,
  providers,
  type BackupFile,
  type Cloud,
  type Provider,
} from './cloud'
import { decryptBackup, digest, encryptBackup, webCrypto } from './crypto'
import { connectDropbox } from './dropbox'
import { connectGoogle, loadGoogle } from './google'
import { getCloud, lastBackup, recordBackup, setCloud } from './session'
import { readBackup, serializeDiary } from './restore'
import SyncControls from './SyncControls'
import { useCloudConnection, type CloudSync } from './useCloudSync'

const clientIds: Record<Provider, string> = {
  google: import.meta.env.VITE_GOOGLE_CLIENT_ID,
  dropbox: import.meta.env.VITE_DROPBOX_APP_KEY,
}

function formatTime(time: number) {
  return new Date(time).toLocaleString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function BackupStatus({ data }: { data: DiaryData }) {
  const last = lastBackup()
  const [current, setCurrent] = useState('')
  useEffect(() => {
    if (!last?.digest) return
    let active = true
    digest(serializeDiary(data))
      .then((value) => {
        if (active) setCurrent(value)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [data, last?.digest])
  if (!last) return null
  return (
    <div>
      <p>
        마지막 백업 {formatTime(last.time)} · {providers[last.provider]}
      </p>
      {current && current !== last.digest && <strong>백업하지 않은 변경 있음</strong>}
    </div>
  )
}

const Summary = memo(function Summary({ data }: { data: DiaryData }) {
  const dates = Object.keys(data.entries)
  const goals = Object.keys(data.goals)
  const books = Object.keys(data.books)
  let first = '',
    last = ''
  for (const keys of [dates, goals, books])
    for (const key of keys) {
      if (!first || key < first) first = key
      if (key > last) last = key
    }
  return (
    <p>
      {first && (
        <>
          {first} ~ {last}
          <br />
        </>
      )}
      일기 {dates.length}개 · 월간 노트 {books.length}개 · 목표 {goals.length}개 · 설정
    </p>
  )
})

interface Props {
  data: DiaryData
  review: (backup: DiaryData) => void
  sync: CloudSync
}

export default function CloudPanel({ data, review, sync }: Props) {
  const cloud = useCloudConnection()
  const [selected, setSelected] = useState<Provider>()
  const [files, setFiles] = useState<BackupFile[]>()
  const [action, setAction] = useState<BackupFile | 'upload'>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  function connect(next?: Cloud) {
    if (!open.current) return
    if (!next) sync.stop()
    setCloud(next)
    setSelected(undefined)
    setFiles(undefined)
    setAction(undefined)
    setMessage('')
  }

  function onError(error: unknown) {
    if (error instanceof AuthorizationExpired) connect()
    setMessage(
      error instanceof Error && !(error instanceof TypeError)
        ? error.message
        : '연결을 확인한 뒤 다시 시도해 주세요.',
    )
  }

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try {
      await task()
    } catch (error) {
      onError(error)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    setFiles(undefined)
    setAction(undefined)
    if (!cloud) {
      setBusy(false)
      return
    }
    let active = true
    setBusy(true)
    cloud
      .list()
      .then((items) => {
        if (active) setFiles(items)
      })
      .catch((error) => {
        if (active) onError(error)
      })
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => {
      active = false
    }
  }, [cloud, refresh])

  function choose(provider: Provider) {
    void run(async () => {
      setSelected(undefined)
      if (!clientIds[provider]) {
        throw new Error(
          providers[provider] + '는 이 버전에서 연결 설정이 필요해요. 위의 파일 저장을 이용해 주세요.',
        )
      }
      webCrypto()
      if (!navigator.onLine) throw new Error('인터넷 연결을 확인해 주세요.')
      if (provider === 'google') await loadGoogle()
      setSelected(provider)
    })
  }

  async function submit(service: Cloud, mode: BackupFile | 'upload', form: FormData) {
    const password = String(form.get('password'))
    if (mode === 'upload') {
      if (password !== form.get('confirm')) throw new Error('입력한 두 암호가 달라요.')
      const text = serializeDiary(data)
      const checksum = await digest(text)
      const encrypted = await encryptBackup(text, password)
      if (getCloud() !== service) return
      await service.upload(backupName(), encrypted)
      if (getCloud() !== service) return
      recordBackup({ provider: service.provider, time: Date.now(), digest: checksum })
      setMessage('새 백업을 저장했어요.')
      setRefresh((value) => value + 1)
    } else {
      const file = await service.download(mode.id)
      const backup = readBackup(await decryptBackup(file, password))
      if (open.current) review(backup)
    }
    setAction(undefined)
  }

  return (
    <div className="wb-cloud">
      <strong>클라우드 동기화와 백업</strong>
      <BackupStatus data={data} />
      {!cloud && (
        <>
          <p>서비스를 연결한 뒤 원하는 때에 기록을 동기화하거나 암호화 백업을 저장할 수 있어요.</p>
          {sync.message && <p role="status">{sync.message}</p>}
          <div className="wb-actions">
            {(['google', 'dropbox'] as const).map((provider) => (
              <button
                type="button"
                key={provider}
                aria-pressed={selected === provider}
                disabled={busy}
                onClick={() => choose(provider)}
              >
                {providers[provider]}
              </button>
            ))}
          </div>
          {selected && (
            <div className="wb-box">
              <p>
                {selected === 'google'
                  ? 'Worday가 만든 Drive 파일만 열고 저장해요.'
                  : 'Dropbox의 앱 전용 폴더만 사용해요.'}
              </p>
              <button
                type="button"
                disabled={busy}
                className="wb-primary"
                onClick={() =>
                  run(async () =>
                    connect(
                      await (selected === 'google'
                        ? connectGoogle(clientIds.google)
                        : connectDropbox(clientIds.dropbox)),
                    ),
                  )
                }
              >
                {providers[selected]} 연결하기
              </button>
            </div>
          )}
        </>
      )}
      {cloud && !action && (
        <>
          <p>{providers[cloud.provider]} 연결됨</p>
          <SyncControls key={cloud.provider} cloud={cloud} sync={sync} />
          <strong>수동 백업</strong>
          {files &&
            (files.length ? (
              <div className="wb-list">
                {files.map((file) => (
                  <button
                    type="button"
                    key={file.id}
                    disabled={busy}
                    onClick={() => {
                      setAction(file)
                      setMessage('')
                    }}
                  >
                    {formatTime(file.time)} 복원
                  </button>
                ))}
              </div>
            ) : (
              <p>저장된 백업이 없어요.</p>
            ))}
          <div className="wb-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMessage('')
                setRefresh((x) => x + 1)
              }}
            >
              <RefreshCw size={16} aria-hidden />
              새로고침
            </button>
            <button
              type="button"
              disabled={busy || !files}
              onClick={() => {
                setMessage('')
                setAction('upload')
              }}
            >
              <CloudUpload size={16} aria-hidden />
              지금 백업
            </button>
          </div>
          <button type="button" disabled={busy} onClick={() => connect()}>
            <Unplug size={16} aria-hidden />
            연결 해제
          </button>
          <p>이 기기의 연결만 해제해요. 기존 백업과 서비스 접근 권한은 그대로 남아요.</p>
        </>
      )}
      {cloud && action && (
        <form
          className="wb-box"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            void run(() => submit(cloud, action, form))
          }}
        >
          <strong>
            {providers[cloud.provider]} · {action === 'upload' ? '새 백업' : formatTime(action.time)}
          </strong>
          {action === 'upload' && (
            <>
              <Summary data={data} />
              <p>
                백업 암호를 8자 이상으로 정해 주세요. 다른 기기에서도 이 암호가 필요해요. 잊으면 복구할 수
                없어요.
              </p>
            </>
          )}
          <input
            type="password"
            name="password"
            aria-label="백업 암호"
            placeholder="백업 암호"
            autoComplete="off"
            required
            disabled={busy}
          />
          {action === 'upload' && (
            <input
              type="password"
              name="confirm"
              placeholder="백업 암호 확인"
              aria-label="백업 암호 확인"
              autoComplete="off"
              required
              disabled={busy}
            />
          )}
          <div className="wb-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setAction(undefined)
                setMessage('')
              }}
            >
              취소
            </button>
            <button type="submit" className="wb-primary" disabled={busy}>
              {action === 'upload' ? '암호화해 백업' : '복원 미리보기'}
            </button>
          </div>
        </form>
      )}
      {(message || busy) && <p role="status">{busy ? '잠시만 기다려 주세요…' : message}</p>}
    </div>
  )
}
