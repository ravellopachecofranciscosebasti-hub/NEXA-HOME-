import { z } from 'zod'

export type Verification = { type: string; verified_at: string | null; valid: boolean }
export type Review = { rating: number; comment: string | null; author: string; created_at: string }
export type AssistantCard = {
  id: string
  display_name: string
  bio: string | null
  years_experience: number
  rating_avg: number
  rating_count: number
  hourly_rate: number
  verifications: Verification[]
  reviews: Review[]
}

// Política de ejemplo: ajústala a la que definió el grupo en TA2. Se guarda dentro de cada reserva.
export const CANCELLATION_POLICY = {
  version: 'cancelacion-2026-11',
  rules: [
    'Cancelación gratuita hasta 24 horas antes del servicio.',
    'Entre 24 y 6 horas antes: se retiene el 30 % del servicio.',
    'Con menos de 6 horas, o si no hay nadie en casa: se cobra el 100 %.',
    'Si la asistente cancela o no llega, se reembolsa el 100 % y buscamos un reemplazo.',
  ],
}

export function computePrice(rate: number, durationMin: number, feePct: number) {
  const r2 = (n: number) => Math.round(n * 100) / 100
  const subtotal = r2((rate * durationMin) / 60)
  const fee = r2((subtotal * feePct) / 100)
  return { hours: durationMin / 60, subtotal, fee, feePct, total: r2(subtotal + fee) }
}

export const money = (n: number | string) => `S/ ${Number(n).toFixed(2)}`

export const fmtDay = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('es-PE', {
    timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long',
  })

export const fmtShort = (ts: string) =>
  new Date(ts).toLocaleDateString('es-PE', {
    timeZone: 'America/Lima', day: 'numeric', month: 'short', year: 'numeric',
  })

const ADDRESS_CHARS = /^[\p{L}\p{N}\s.,#°º/()-]+$/u

export const addressSchema = z.object({
  direccion: z
    .string({ error: 'Escribe la dirección exacta del servicio.' })
    .trim()
    .min(8, 'La dirección es muy corta.')
    .max(160, 'La dirección es muy larga (máximo 160 caracteres).')
    .regex(ADDRESS_CHARS, 'La dirección tiene caracteres no permitidos.'),
  referencia: z
    .string()
    .trim()
    .max(120, 'La referencia es muy larga (máximo 120 caracteres).')
    .regex(ADDRESS_CHARS, 'La referencia tiene caracteres no permitidos.')
    .optional(),
})
