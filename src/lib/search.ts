import { z } from 'zod'

export const CATEGORIES = [
  { slug: 'limpieza', name: 'Limpieza', hint: 'Hogar y ambientes', enabled: true },
  { slug: 'lavado-planchado', name: 'Lavado y Planchado', hint: 'En tu domicilio', enabled: true },
  { slug: 'cocina', name: 'Cocina Programada', hint: 'Menús para la semana', enabled: false },
  { slug: 'jardineria', name: 'Jardinería', hint: 'Áreas verdes', enabled: false },
] as const

export const SLOTS = [
  { slug: 'manana', name: 'Mañana', time: '9:00 a. m.' },
  { slug: 'tarde', name: 'Tarde', time: '2:00 p. m.' },
] as const

const DAY_MS = 86_400_000

// Fecha de hoy en Lima (UTC-5) como AAAA-MM-DD
export function todayInLima(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
}

export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d) + n * DAY_MS).toISOString().slice(0, 10)
}

// Se puede reservar desde mañana y hasta 60 días adelante
export function dateRange() {
  const today = todayInLima()
  return { min: addDays(today, 1), max: addDays(today, 60) }
}

// Parámetros de búsqueda: solo slugs y una fecha, nada sensible
export const searchSchema = z
  .object({
    servicio: z.enum(['limpieza', 'lavado-planchado'], { error: 'Elige un servicio disponible.' }),
    distrito: z.string().regex(/^[a-z0-9-]{2,40}$/, 'Elige un distrito.'),
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige una fecha.'),
    bloque: z.enum(['manana', 'tarde'], { error: 'Elige un horario.' }),
  })
  .superRefine((v, ctx) => {
    const dt = new Date(`${v.fecha}T00:00:00Z`)
    const real = !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === v.fecha
    const { min, max } = dateRange()
    if (!real || v.fecha < min || v.fecha > max) {
      ctx.addIssue({
        code: 'custom',
        path: ['fecha'],
        message: 'Elige una fecha entre mañana y los próximos 60 días.',
      })
    }
  })

export type SearchParams = z.infer<typeof searchSchema>
