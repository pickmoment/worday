import { authorizedRequest, backupFiles, syncFiles, type Cloud } from './cloud'
import { base64Url, digest } from './crypto'

function authorizationCode(popup: Window, url: string, state: string) {
  return new Promise<string>((resolve, reject) => {
    const timer = window.setInterval(() => {
      if (popup.closed) finish()
    }, 500)
    function finish(code?: string) {
      window.clearInterval(timer)
      window.removeEventListener('message', receive)
      popup.close()
      if (code) resolve(code)
      else reject(new Error('Dropbox 연결이 취소됐어요.'))
    }
    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== popup || event.data?.state !== state) return
      finish(typeof event.data.code === 'string' ? event.data.code : undefined)
    }
    window.addEventListener('message', receive)
    popup.location.href = url
  })
}

export async function connectDropbox(clientId: string): Promise<Cloud> {
  const popup = window.open('about:blank', '_blank', 'popup,width=560,height=680')
  if (!popup) throw new Error('브라우저에서 팝업을 허용해 주세요.')
  const redirect = dropboxCallbackUrl()
  const state = base64Url(crypto.getRandomValues(new Uint8Array(32)))
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(64)))
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirect,
    state,
    response_type: 'code',
    token_access_type: 'online',
    code_challenge_method: 'S256',
    code_challenge: await digest(verifier),
    scope: 'files.metadata.read files.content.read files.content.write',
  })
  const code = await authorizationCode(popup, 'https://www.dropbox.com/oauth2/authorize?' + params, state)
  const response = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    body: new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirect,
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
    }),
  })
  const auth = await response.json()
  if (!response.ok || !auth.access_token) throw new Error('Dropbox에 다시 연결해 주세요.')
  return dropbox(auth.access_token, Number(auth.expires_in))
}

export function dropboxCallbackUrl() {
  return new URL(import.meta.env.BASE_URL + 'oauth-callback.html', location.href).href
}

type DropboxItem = { '.tag': string; id: string; name: string }

export function dropbox(token: string, seconds: number): Cloud {
  const request = authorizedRequest(token, seconds)
  const content = 'https://content.dropboxapi.com/2/files/'
  async function listFiles() {
    let cursor: string | undefined
    const items: DropboxItem[] = []
    do {
      const url = 'https://api.dropboxapi.com/2/files/list_folder' + (cursor ? '/continue' : '')
      const page = await (
        await request(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cursor ? { cursor } : { path: '' }),
        })
      ).json()
      items.push(...page.entries)
      cursor = page.has_more ? page.cursor : undefined
    } while (cursor)
    return items.filter((item) => item['.tag'] === 'file')
  }
  return {
    provider: 'dropbox',
    async list() {
      return backupFiles(await listFiles())
    },
    async listSync() {
      return syncFiles(await listFiles())
    },
    async download(id) {
      return (
        await request(content + 'download', {
          method: 'POST',
          headers: { 'Dropbox-API-Arg': JSON.stringify({ path: id }) },
        })
      ).text()
    },
    async upload(name, encrypted) {
      const result = await request(content + 'upload', {
        method: 'POST',
        body: encrypted,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Dropbox-API-Arg': JSON.stringify({ path: '/' + name, mode: 'add', strict_conflict: true }),
        },
      })
      const { id } = await result.json()
      if (typeof id !== 'string' || !id)
        throw new Error('백업 성공 여부를 확인할 수 없어요. 목록을 새로고침해 주세요.')
      return id
    },
  }
}
