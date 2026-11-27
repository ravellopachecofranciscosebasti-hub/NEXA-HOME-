'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { decrypt, safeEqual } from '@/lib/crypto'
import { UUID_RE } from '@/lib/validation'
import { error } from 'console'

type Result = { error?: string; notice?: string }

async function ownedByAssistant(bookingId: string) {
  if (!UUID_RE.test(bookingId)) return null
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims?.sub
  if (!userId) return null

  const admin = supabaseAdmin()
  const { data: assistant } = await admin
    .from('assistants')
    .select('id, display_name')
    .eq('user_id', userId)
    .eq('status', 'active') // <-- Solo asistentes activos pueden operar
    .maybeSingle()
  if (!assistant) return null

  const { data: booking } = await admin
    .from('bookings')
    .select('id, status, assistant_id')
    .eq('id', bookingId)
    .eq('assistant_id', assistant.id)
    .maybeSingle()

  return booking ? { userId, assistant, booking } : null
}

export async function assistantCheckIn(form: FormData): Promise<Result> {
  const id = String(form.get('id') ?? '')
  const code = z.string().regex(/^\d{6}$/).safeParse(form.get('code'))
  if (!code.success) return { error: 'Ingresa el código de 6 dígitos del cliente.' }

  const ctx = await ownedByAssistant(id)
  if (!ctx) return { error: 'No tienes permiso sobre esta reserva.' }
  if (ctx.booking.status !== 'confirmed') return { error: 'Esta reserva ya inició o finalizó.' }

  const admin = supabaseAdmin()
  const { data: otp } = await admin
    .from('booking_otps')
    .select('id, code_enc, attempts, used_at')
    .eq('booking_id', ctx.booking.id)
    .eq('purpose', 'checkin')
    .maybeSingle()

  if (!otp || otp.used_at) return { error: 'El código ya fue usado.' }
  if (otp.attempts >= 5) return { error: 'Código bloqueado por demasiados intentos.' }

  let expected: string
  try {
    expected = decrypt(otp.code_enc)
  } catch {
    return { error: 'No se pudo verificar el código.' }
  }

  if (!safeEqual(expected, code.data)) {
    await admin.from('booking_otps').update({ attempts: otp.attempts + 1 }).eq('id', otp.id)
    return { error: `Código incorrecto. Intentos restantes: ${4 - otp.attempts}.` }
  }

  const now = new Date().toISOString()
  const { error: updErr } = await admin
    .from('bookings')
    .update({ status: 'in_progress', checked_in_at: now, started_at: now })
    .eq('id', ctx.booking.id)
  if (updErr) return { error: `Error al iniciar servicio: ${updErr.message}` }

  await admin.from('booking_otps').update({ used_at: now }).eq('id', otp.id)
  await admin.from('audit_logs').insert({
    actor_id: ctx.userId,
    action: 'assistant.checkin',
    entity: 'booking',
    entity_id: ctx.booking.id,
  })

  revalidatePath('/asistente')
  revalidatePath(`/reserva/${ctx.booking.id}`)
  return { notice: '¡Check-in confirmado! El servicio ahora está en progreso.' }
}

export async function assistantFinishService(form: FormData): Promise<Result> {
  const id = String(form.get('id') ?? '')
  const ctx = await ownedByAssistant(id)
  if (!ctx) return { error: 'No tienes permiso sobre esta reserva.' }
  if (ctx.booking.status !== 'in_progress') return { error: 'El servicio aún no está en progreso.' }

  const admin = supabaseAdmin()
  const { error: finErr } = await admin
    .from('bookings')
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('id', ctx.booking.id)
  if (finErr) return { error: `Error al finalizar: ${finErr.message}` }

  await admin.from('audit_logs').insert({
    actor_id: ctx.userId,
    action: 'assistant.completed',
    entity: 'booking',
    entity_id: ctx.booking.id,
  })

  revalidatePath('/asistente')
  revalidatePath(`/reserva/${ctx.booking.id}`)
  return { notice: 'Servicio finalizado correctamente. El cliente ya puede calificarte.' }
}
const applySchema = z.object({
  display_name: z.string().trim().min(3, 'Ingresa tu nombre público (mínimo 3 caracteres).').max(60),
  years_experience: z.coerce.number().int().min(0, 'Experiencia inválida.').max(50),
  bio: z.string().trim().min(20, 'Cuéntanos un poco más sobre tu experiencia (mínimo 20 caracteres).').max(400),
  dni: z.string().regex(/^\d{8}$/, 'El DNI debe tener 8 dígitos.'),
 has_clean_record: z.literal('on', {
    error: 'Debes confirmar que cuentas con antecedentes vigentes.',
  }),
})

export async function applyAsAssistant(form: FormData): Promise<Result> {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims?.sub
  if (!userId) return { error: 'Debes iniciar sesión.' }

  const parsed = applySchema.safeParse({
    display_name: form.get('display_name'),
    years_experience: form.get('years_experience'),
    bio: form.get('bio'),
    dni: form.get('dni'),
    has_clean_record: form.get('has_clean_record'),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const admin = supabaseAdmin()

  // Verificar si ya tiene solicitud
  const { data: existing } = await admin
    .from('assistants')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()

  if (existing) {
    return { error: 'Ya tienes una solicitud registrada.' }
  }

  const { data: created, error: insertErr } = await admin
    .from('assistants')
    .insert({
      user_id: userId,
      display_name: parsed.data.display_name,
      years_experience: parsed.data.years_experience,
      bio: parsed.data.bio,
      status: 'pending',
    })
    .select('id')
    .single()

  if (insertErr || !created) {
    console.error("Error Supabase:", insertErr)
    return { error: 'No pudimos registrar tu solicitud. Inténtalo de nuevo.' }
  }

  await admin.from('audit_logs').insert({
    actor_id: userId,
    action: 'assistant.applied',
    entity: 'assistant',
    entity_id: created.id,
    meta: { dni_last4: parsed.data.dni.slice(-4) },
  })

  revalidatePath('/asistente')
  return { notice: 'Solicitud enviada. Revisaremos tu DNI y antecedentes para activar tu perfil.' }
}