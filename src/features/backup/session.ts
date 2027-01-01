import { providers, type Cloud, type Provider } from './cloud'
import { setBrowserClientId } from './clientIds'
import { clearSyncCheckpoints } from './sync'

export interface LastBackup {
  provider: Provider
  time: number
  digest: string
}

const storageKey = 'worday.lastBackup'
let cloud: Cloud | undefined
let last: LastBackup | undefined
const listeners = new Set<() => void>()

export function subscribeCloud(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getCloud() {
  return cloud
}

export function setCloud(value?: Cloud) {
  if (cloud === value) return
  cloud = value
  for (const listener of listeners) listener()
}

export function lastBackup(): LastBackup | undefined {
  if (last) return last
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (
      saved &&
      Object.hasOwn(providers, saved.provider) &&
      Number.isFinite(saved.time) &&
      typeof saved.digest === 'string'
    )
      return saved
  } catch {
    /* Storage is optional. */
  }
}

export function recordBackup(backup: LastBackup) {
  last = backup
  try {
    localStorage.setItem(storageKey, JSON.stringify(last))
  } catch {
    /* The upload succeeded even if this device cannot save its status. */
  }
}

export function clearBackupSession() {
  setCloud()
  clearSyncCheckpoints()
  last = undefined
  try {
    localStorage.removeItem(storageKey)
  } catch {
    /* Storage is optional. */
  }
  for (const provider of ['google', 'dropbox'] as const) {
    try {
      setBrowserClientId(provider)
    } catch {
      /* Storage is optional. */
    }
  }
}
