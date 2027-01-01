import { authorizedRequest, backupFiles, syncFiles, type Cloud } from './cloud'

type GoogleAuth = {
  initTokenClient(options: {
    client_id: string
    scope: string
    include_granted_scopes: boolean
    callback: (response: { access_token?: string; expires_in: number; error?: string }) => void
    error_callback: () => void
  }): { requestAccessToken(): void }
}

function getAuth() {
  return (window as Window & { google?: { accounts: { oauth2: GoogleAuth } } }).google?.accounts.oauth2
}

export function googleAuthReady() {
  return Boolean(getAuth())
}

// Load only after the user explicitly selects Google. The next tap opens the popup.
export function loadGoogle() {
  if (getAuth()) return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      script.remove()
      reject(new Error('Google에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.'))
    }
    document.head.append(script)
  })
}

export function connectGoogle(clientId: string): Promise<Cloud> {
  return new Promise((resolve, reject) => {
    const auth = getAuth()
    const cancel = () => reject(new Error('Google 연결을 완료하지 못했어요. 팝업 허용 여부를 확인해 주세요.'))
    if (!auth) return cancel()
    auth
      .initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/drive.file',
        include_granted_scopes: false,
        callback(response) {
          if (response.error || !response.access_token) return cancel()
          resolve(googleDrive(response.access_token, Number(response.expires_in)))
        },
        error_callback: cancel,
      })
      .requestAccessToken()
  })
}

const endpoint = 'https://www.googleapis.com/drive/v3/files'
const folderType = 'application/vnd.google-apps.folder'
type DriveFile = { name: string; id: string }

export function googleDrive(token: string, seconds: number): Cloud {
  const request = authorizedRequest(token, seconds)
  async function listFiles(query: string) {
    const items: DriveFile[] = []
    const params = new URLSearchParams({
      q: 'trashed = false and ' + query,
      spaces: 'drive',
      fields: 'nextPageToken,files(id,name)',
      pageSize: '1000',
    })
    do {
      const page = await (await request(endpoint + '?' + params)).json()
      items.push(...page.files)
      if (!page.nextPageToken) break
      params.set('pageToken', page.nextPageToken)
    } while (true)
    return items
  }

  async function folder() {
    const folders = await listFiles("name = 'Worday' and mimeType = '" + folderType + "'")
    if (folders.length) return folders[0].id
    const result = await request(endpoint + '?fields=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Worday', mimeType: folderType }),
    })
    const file = await result.json()
    if (!file.id) throw new Error('Worday 폴더를 만들 수 없어요.')
    return file.id
  }

  return {
    provider: 'google',
    async list() {
      return backupFiles(await listFiles("name contains 'worday-' and mimeType = 'application/json'"))
    },
    async listSync() {
      return syncFiles(await listFiles("name contains 'worday-sync-' and mimeType = 'application/json'"))
    },
    async download(id) {
      return (await request(endpoint + '/' + encodeURIComponent(id) + '?alt=media')).text()
    },
    async upload(name, encrypted) {
      const metadata = JSON.stringify({ name, parents: [await folder()], mimeType: 'application/json' })
      const boundary = crypto.randomUUID()
      const part = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'
      const body = [part + metadata, part + encrypted, '--' + boundary + '--'].join('\r\n')
      const result = await request(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
        {
          method: 'POST',
          headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
          body,
        },
      )
      const { id } = await result.json()
      if (typeof id !== 'string' || !id)
        throw new Error('백업 성공 여부를 확인할 수 없어요. 목록을 새로고침해 주세요.')
      return id
    },
  }
}
