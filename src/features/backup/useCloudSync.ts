import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { DiaryData } from '../../domain/types'
import { AuthorizationExpired, type Cloud } from './cloud'
import { getCloud, setCloud, subscribeCloud } from './session'
import {
  localClearKey,
  localClearMarker,
  markLocalClear,
  SyncClient,
  type SyncConflict,
  type SyncResolution,
} from './sync'

interface DiaryAccess {
  currentSyncData: () => DiaryData | undefined
  readSyncData: () => Promise<DiaryData | undefined>
  applySyncData: (next: DiaryData, expected: DiaryData) => Promise<void>
}

interface SyncStatus {
  busy?: boolean
  conflict?: SyncConflict
  message?: string
  time?: number
  reconnect?: boolean
}

export function useCloudConnection() {
  return useSyncExternalStore(subscribeCloud, getCloud)
}

export function useCloudSync({ currentSyncData, readSyncData, applySyncData }: DiaryAccess) {
  const cloud = useCloudConnection()
  const [unlocked, setUnlocked] = useState(false)
  const [status, setStatus] = useState<SyncStatus>({})
  const client = useRef<SyncClient>(undefined)
  const clearMarker = useRef<string | null>(null)
  const inFlight = useRef(false)

  const stop = useCallback(() => {
    client.current = undefined
    setUnlocked(false)
    setStatus({})
  }, [])

  const run = useCallback(
    async (resolution?: SyncResolution) => {
      const selected = client.current
      if (!selected || inFlight.current) return
      const active = () =>
        client.current === selected &&
        getCloud() === selected.cloud &&
        clearMarker.current === localClearMarker()
      if (!active()) return
      if (!navigator.onLine) {
        setStatus((old) => ({ ...old, message: '인터넷에 연결한 뒤 다시 동기화해 주세요.' }))
        return
      }

      inFlight.current = true
      setStatus((old) => ({ ...old, busy: true, message: undefined }))
      try {
        const sync = async () => {
          if (!active()) return 'retry'
          const local = await readSyncData()
          if (!active() || !local) return 'retry'
          return selected.run({ local, active, current: currentSyncData, apply: applySyncData, resolution })
        }
        const result = navigator.locks
          ? await navigator.locks.request('worday-cloud-sync', { ifAvailable: true }, (lock) =>
              lock ? sync() : 'retry',
            )
          : await sync()
        if (!active()) return
        if (typeof result === 'object') setStatus({ conflict: result })
        else if (result === 'done') setStatus({ time: Date.now() })
        else {
          setStatus((old) => ({
            time: old.time,
            conflict: old.conflict,
            message: '기기 저장과 다른 창의 동기화가 끝난 뒤 다시 시도해 주세요.',
          }))
        }
      } catch (failure) {
        if (!active()) return
        if (failure instanceof AuthorizationExpired) {
          stop()
          setCloud()
        }
        setStatus((old) => ({
          time: old.time,
          conflict: failure instanceof AuthorizationExpired ? undefined : old.conflict,
          reconnect: failure instanceof AuthorizationExpired,
          message:
            failure instanceof Error && !(failure instanceof TypeError)
              ? failure.message
              : '동기화하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.',
        }))
      } finally {
        inFlight.current = false
      }
    },
    [applySyncData, currentSyncData, readSyncData, stop],
  )

  useEffect(() => {
    if (client.current && client.current.cloud !== cloud) stop()
  }, [cloud, stop])

  useEffect(() => {
    function clearConnection(event: StorageEvent) {
      if (event.key !== localClearKey || event.newValue === clearMarker.current) return
      stop()
      setCloud()
    }
    window.addEventListener('storage', clearConnection)
    return () => window.removeEventListener('storage', clearConnection)
  }, [stop])

  function unlockAndRun(service: Cloud, password: string) {
    if (getCloud() !== service) return
    client.current = new SyncClient(service, password)
    clearMarker.current = localClearMarker()
    setStatus({})
    setUnlocked(true)
    void run()
  }

  function stopForLocalClear() {
    stop()
    markLocalClear()
  }

  return { ...status, unlocked, unlockAndRun, stop, stopForLocalClear, run }
}

export type CloudSync = ReturnType<typeof useCloudSync>
