import { providers, type Cloud, type Provider } from './cloud'

export interface LastBackup {
  provider: Provider
  time: number
  digest: string
}

const storageKey = 'worday.lastBackup'
let cloud: Cloud | undefined
let last: LastBackup | undefined

export function getCloud() {
  return cloud
}

export function setCloud(value?: Cloud) {
  cloud = value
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
  cloud = undefined
  last = undefined
  try {
    localStorage.removeItem(storageKey)
  } catch {
    /* Storage is optional. */
  }
}
