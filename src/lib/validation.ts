import { z } from 'zod'

// Validación compartida: el navegador la usa para avisar rápido; el servidor la repite (es la que protege).

const req = (msg: string) => z.string({ error: msg })

export const nameSchema = req('Escribe tu nombre completo.')
  .trim()
  .min(2, 'Escribe tu nombre (mínimo 2 letras).')
  .max(60, 'El nombre es demasiado largo (máximo 60 caracteres).')
  .regex(/^[\p{L}\p{M}][\p{L}\p{M}'. -]*$/u, 'El nombre solo puede tener letras y espacios.')

export const emailSchema = req('Ingresa tu correo.')
  .trim()
  .toLowerCase()
  .max(120, 'El correo es demasiado largo.')
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Ingresa un correo válido.')

export const passwordSchema = req('Ingresa una contraseña.')
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .max(72, 'La contraseña es demasiado larga (máximo 72 caracteres).')

export const roleSchema = z.enum(['client', 'assistant'])

const CONSENT_MSG = 'Debes aceptar el consentimiento de datos personales para registrarte.'

export const signUpSchema = z.object({
  full_name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: roleSchema.default('client'),
  accept: req(CONSENT_MSG).refine((v) => v === 'on', { error: CONSENT_MSG }),
  next: z.string().optional(),
})

export const signInSchema = z.object({
  email: emailSchema,
  password: req('Ingresa tu contraseña.').min(1, 'Ingresa tu contraseña.').max(72, 'Contraseña inválida.'),
  next: z.string().optional(),
})

export type AuthResult = { error?: string; notice?: string }

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Solo rutas internas: evita que alguien use ?next=https://sitio-malo.com
export function safeNext(v?: string) {
  return v && v.length <= 300 && /^\/(?!\/)[A-Za-z0-9/_\-?=&%.]*$/.test(v) ? v : '/'
}

// Convierte un FormData en un objeto simple (solo textos no vacíos).
export function formToObject(form: FormData, keys: string[]) {
  const out: Record<string, string | undefined> = {}
  for (const k of keys) {
    const v = form.get(k)
    out[k] = typeof v === 'string' && v !== '' ? v : undefined
  }
  return out
}
