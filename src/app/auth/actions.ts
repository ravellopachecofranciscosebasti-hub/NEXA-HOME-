'use server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { cookies } from 'next/headers'
import {
  formToObject, safeNext, signInSchema, signUpSchema, type AuthResult,
} from '@/lib/validation'

const POLICY_VERSION = process.env.POLICY_VERSION ?? '2026-11'
const KEYS = ['full_name', 'email', 'password', 'role', 'accept', 'next']

// Campos: full_name, email, password, role (client | assistant), accept ("on"), next
export async function signUp(form: FormData): Promise<AuthResult> {
  const parsed = signUpSchema.safeParse(formToObject(form, KEYS))
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const { full_name, email, password, role, next } = parsed.data

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // El consentimiento y la solicitud de asistente se registran en la base de datos al crear el usuario
    options: {
      data: {
        full_name,
        policy_version: POLICY_VERSION,
        requested_role: role === 'assistant' ? 'assistant' : 'client',
      },
    },
  })
  if (error) return { error: 'No pudimos crear la cuenta. Si ya tienes una, usa «Ingresar».' }
  if (!data.session) {
    return { notice: 'Cuenta creada. Revisa tu correo para confirmarla y luego ingresa.' }
  }
  redirect(safeNext(next))
}

// Campos: email, password, next
export async function signIn(form: FormData): Promise<AuthResult> {
  const parsed = signInSchema.safeParse(formToObject(form, KEYS))
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const { email, password, next } = parsed.data

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  // Mensaje genérico: no revela si el correo existe
  if (error || !data.user) return { error: 'Correo o contraseña incorrectos.' }

  // Sin consentimiento registrado no se permite usar la plataforma
  const { count } = await supabase
    .from('consents')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', data.user.id)
    .eq('purpose', 'terminos')
    .is('revoked_at', null)
  if (!count) {
    await supabase.auth.signOut()
    return { error: 'Tu cuenta no tiene el consentimiento de datos registrado. Crea la cuenta desde «Registrarme».' }
  }
  redirect(safeNext(next))
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  const cookieStore = await cookies()
  cookieStore.delete('nexa_mode')
  redirect('/')
}