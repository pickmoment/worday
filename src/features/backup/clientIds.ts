import type { Provider } from './cloud'

export const clientIdLabels = { google: 'Client ID', dropbox: 'App key' }

export const defaultClientIds: Record<Provider, string | undefined> = {
  google: import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim(),
  dropbox: import.meta.env.VITE_DROPBOX_APP_KEY?.trim(),
}

const storageKey = (provider: Provider) => 'worday.cloud.clientId.' + provider

export function browserClientId(provider: Provider) {
  try {
    return localStorage.getItem(storageKey(provider)) ?? undefined
  } catch {
    return undefined
  }
}

export function setBrowserClientId(provider: Provider, value?: string) {
  const id = value?.trim()
  const valid = provider === 'google' ? /^[\w-]+\.apps\.googleusercontent\.com$/ : /^[\w-]+$/
  if (id !== undefined && (!valid.test(id) || id.length > 256)) {
    throw new Error(`공급자 콘솔에서 공개 ${clientIdLabels[provider]}를 복사해 입력해 주세요.`)
  }
  try {
    if (id === undefined) localStorage.removeItem(storageKey(provider))
    else localStorage.setItem(storageKey(provider), id)
  } catch {
    throw new Error('이 브라우저에서 연결 설정을 저장하거나 지울 수 없어요.')
  }
  return id
}
