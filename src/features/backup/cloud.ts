export type Provider = 'google' | 'dropbox'
export const providers = { google: 'Google Drive', dropbox: 'Dropbox' }
export interface BackupFile {
  id: string
  name: string
  time: number
}

export interface SyncFile {
  id: string
  name: string
  revision: string
  parents: string[]
}

export interface Cloud {
  provider: Provider
  list(): Promise<BackupFile[]>
  listSync(): Promise<SyncFile[]>
  download(id: string): Promise<string>
  upload(name: string, encrypted: string): Promise<string>
}

const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const syncFilename = new RegExp(`^worday-sync-(${uuid})((?:\\.${uuid}){0,2})\\.json$`)

export function syncFiles(files: { id: string; name: string }[]): SyncFile[] {
  return files.flatMap(({ id, name }) => {
    const match = syncFilename.exec(name)
    if (!match) return []
    return [{ id, name, revision: match[1], parents: match[2].split('.').slice(1) }]
  })
}

export function backupName(date = new Date()) {
  return 'worday-' + date.toISOString().replaceAll(':', '-') + '-' + crypto.randomUUID() + '.json'
}

export function backupFiles(files: { id: string; name: string }[]): BackupFile[] {
  const found: BackupFile[] = []
  for (const { id, name } of files) {
    const match = /^worday-(\d{4}-\d\d-\d\dT\d\d)-(\d\d)-(\d\d\.\d{3}Z)-[\da-f-]{36}\.json$/.exec(name)
    if (!match) continue
    const time = Date.parse(match[1] + ':' + match[2] + ':' + match[3])
    if (Number.isFinite(time)) found.push({ id, name, time })
  }
  return found.sort((a, b) => b.time - a.time)
}

export class AuthorizationExpired extends Error {
  constructor() {
    super('연결이 만료됐어요. 다시 연결해 주세요.')
  }
}

// The token lives only inside this session's API methods.
export function authorizedRequest(token: string, seconds: number) {
  const expiry = Date.now() + seconds * 1000
  return async (url: string, init: RequestInit = {}) => {
    if (Date.now() >= expiry) throw new AuthorizationExpired()
    if (!navigator.onLine)
      throw new Error('인터넷에 연결한 뒤 다시 시도해 주세요. 파일로도 저장할 수 있어요.')
    const headers = new Headers(init.headers)
    headers.set('Authorization', 'Bearer ' + token)
    const response = await fetch(url, {
      ...init,
      headers,
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    }).catch(() => {
      throw new Error('연결을 확인하고 다시 시도해 주세요. 기기 기록은 그대로예요.')
    })
    if (response.ok) return response
    if (response.status === 401) throw new AuthorizationExpired()
    const details = await response.text()
    if (response.status === 507 || /insufficient_space|storageQuotaExceeded/.test(details)) {
      throw new Error('클라우드 저장 공간이 부족해요. 공간을 비우거나 파일로 저장해 주세요.')
    }
    if (response.status === 403)
      throw new Error('접근할 수 없어요. 계정 권한을 확인한 뒤 다시 연결해 주세요.')
    throw new Error('클라우드 요청을 완료하지 못했어요. 다시 시도해 주세요.')
  }
}
