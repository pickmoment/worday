// Version 1 fixes KDF and cipher parameters so a file cannot dictate the work factor.
const format = 'worday.encrypted.v1'
const encoder = new TextEncoder()

function bytesToBase64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(binary)
}

export function base64Url(bytes: Uint8Array) {
  return bytesToBase64(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function decode(value: unknown) {
  if (typeof value !== 'string') throw new Error('잘못된 파일이에요.')
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0))
}

export function webCrypto() {
  if (!globalThis.crypto?.subtle) throw new Error('보안 연결(HTTPS)에서 다시 열어 주세요.')
  return crypto.subtle
}

export async function digest(text: string) {
  return base64Url(new Uint8Array(await webCrypto().digest('SHA-256', encoder.encode(text))))
}

async function keyFor(password: string, salt: Uint8Array<ArrayBuffer>) {
  const subtle = webCrypto()
  const material = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptBackup(plain: string, password: string) {
  const subtle = webCrypto()
  if (password.trim().length < 8) throw new Error('백업 암호는 8자 이상으로 정해 주세요.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await keyFor(password, salt)
  const encrypted = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(format) },
    key,
    encoder.encode(plain),
  )
  return JSON.stringify({
    format,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  })
}

export async function decryptBackup(file: string, password: string) {
  const subtle = webCrypto()
  try {
    const envelope = JSON.parse(file)
    if (envelope.format !== format) throw new Error()
    const salt = decode(envelope.salt)
    const iv = decode(envelope.iv)
    if (salt.length !== 16 || iv.length !== 12) throw new Error()
    const key = await keyFor(password, salt)
    const bytes = await subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(format) },
      key,
      decode(envelope.ciphertext),
    )
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('암호가 맞지 않거나 백업 파일이 손상됐어요.')
  }
}
