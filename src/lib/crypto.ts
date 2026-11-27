import 'server-only'
import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto'

// Cifrado AES-256-GCM de datos sensibles (dirección, código OTP) antes de guardarlos en la base de datos.
function key(): Buffer {
  const hex = process.env.ADDRESS_ENC_KEY ?? ''
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('ADDRESS_ENC_KEY debe tener 64 caracteres hexadecimales')
  return Buffer.from(hex, 'hex')
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), enc.toString('base64')].join(':')
}

export function decrypt(token: string): string {
  const [v, iv, tag, data] = token.split(':')
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Formato cifrado inválido')
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'))
  d.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8')
}

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
