'use server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { decrypt, safeEqual } from '@/lib/crypto'
import { UUID_RE } from '@/lib/validation'

type Result = { error?: string; notice?: string }
const DEMO_OFF = 'El modo demostración está desactivado en este entorno.'

// Confirma que la reserva pertenece a quien hace la solicitud (RLS + sesión)
async function owned(form: FormData) {
  const id = String(form.get('id') ?? '')
  if (!UUID_RE.test(id)) return null
  const supabase = await createClient()
  const { data: c } = await supabase.auth.getClaims()
  const userId = c?.claims?.sub
  if (!userId) return null
  const { data: booking } = await supabase
    .from('bookings').select('id, status, assistant_id').eq('id', id).maybeSingle()
  return booking ? { supabase, userId, booking } : null
}

// Demostración: aquí el cliente hace de asistente y escribe el código que ve en pantalla.
export async function checkIn(form: FormData): Promise<Result> {
  if (process.env.DEMO_MODE !== 'true') return { error: DEMO_OFF }
  const code = z.string().regex(/^\d{6}$/).safeParse(form.get('code'))
  if (!code.success) return { error: 'El código tiene 6 dígitos.' }
  const o = await owned(form)
  if (!o) return { error: 'No encontramos la reserva.' }
  if (o.booking.status !== 'confirmed') return { error: 'Esta reserva ya no espera check-in.' }

  // Leemos el OTP con la sesión del usuario (permitido por RLS)
  const { data: otp, error: otpErr } = await o.supabase
    .from('booking_otps')
    .select('id, code_enc, attempts, used_at')
    .eq('booking_id', o.booking.id)
    .eq('purpose', 'checkin')
    .maybeSingle()

  if (otpErr) return { error: `Error leyendo OTP: ${otpErr.message}` }
  if (!otp) return { error: 'No encontramos el código de esta reserva.' }

  let expected: string
  try { expected = decrypt(otp.code_enc) } catch { return { error: 'No pudimos descifrar el código.' } }
  if (!safeEqual(expected, code.data)) {
    return { error: 'Código incorrecto. Verifica los 6 dígitos.' }
  }

  const now = new Date().toISOString()
  const admin = supabaseAdmin()
  const { error: updErr } = await admin
    .from('bookings')
    .update({ status: 'in_progress', checked_in_at: now })
    .eq('id', o.booking.id)

  if (updErr) {
    return { error: `Revisa SUPABASE_SERVICE_ROLE_KEY en .env.local: ${updErr.message}` }
  }

  await admin.from('booking_otps').update({ used_at: now }).eq('id', otp.id)
  await admin.from('audit_logs').insert({ actor_id: o.userId, action: 'booking.checkin', entity: 'booking', entity_id: o.booking.id })
  revalidatePath(`/reserva/${o.booking.id}`)
  return { notice: 'Check-in validado. El servicio está en progreso.' }
}

export async function finishService(form: FormData): Promise<Result> {
  if (process.env.DEMO_MODE !== 'true') return { error: DEMO_OFF }
  const o = await owned(form)
  if (!o) return { error: 'No encontramos la reserva.' }
  if (o.booking.status !== 'in_progress') return { error: 'El servicio no está en progreso.' }
  const { error: finErr } = await supabaseAdmin()
    .from('bookings')
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('id', o.booking.id)
  if (finErr) return { error: `Error BD: ${finErr.message}` }

  await supabaseAdmin().from('audit_logs').insert({ actor_id: o.userId, action: 'booking.completed', entity: 'booking', entity_id: o.booking.id })
  revalidatePath(`/reserva/${o.booking.id}`)
  return { notice: 'Servicio finalizado. ¿Cómo te fue?' }
}

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(300).optional(),
})

// "María Pérez" -> "María P."
const shortName = (full?: string | null) => {
  const p = (full ?? '').trim().split(/\s+/).filter(Boolean)
  return p.length > 1 ? `${p[0]} ${p[1][0].toUpperCase()}.` : p[0] ?? 'Cliente'
}

export async function submitReview(form: FormData): Promise<Result> {
  const parsed = reviewSchema.safeParse({
    rating: form.get('rating'),
    comment: String(form.get('comment') ?? '') || undefined,
  })
  if (!parsed.success) return { error: 'Elige una calificación de 1 a 5 estrellas.' }
  const o = await owned(form)
  if (!o) return { error: 'No encontramos la reserva.' }
  if (o.booking.status !== 'completed') return { error: 'Solo puedes calificar un servicio finalizado.' }

  const { data: p } = await o.supabase.from('profiles').select('full_name').eq('id', o.userId).maybeSingle()
  const { error } = await supabaseAdmin().rpc('submit_review', {
    p_booking: o.booking.id,
    p_client_id: o.userId,
    p_rating: parsed.data.rating,
    p_comment: parsed.data.comment ?? null,
    p_author: shortName(p?.full_name),
  })
  if (error) return { error: error.code === '23505' ? 'Ya calificaste este servicio.' : 'No pudimos guardar tu calificación.' }
  revalidatePath(`/reserva/${o.booking.id}`)
  return { notice: '¡Gracias por tu calificación!' }
}

export async function toggleFavorite(form: FormData): Promise<Result> {
  const o = await owned(form)
  if (!o) return { error: 'No encontramos la reserva.' }
  const { data: existing } = await o.supabase
    .from('favorites').select('assistant_id').eq('assistant_id', o.booking.assistant_id).maybeSingle()
  const { error } = existing
    ? await o.supabase.from('favorites').delete().eq('assistant_id', o.booking.assistant_id)
    : await o.supabase.from('favorites').insert({ assistant_id: o.booking.assistant_id })
  if (error) return { error: 'No pudimos actualizar tus favoritos.' }
  return { notice: existing ? 'Quitada de favoritos.' : 'Guardada en favoritos.' }
}

const incidentSchema = z.object({
  category: z.enum(['no_llego', 'conducta', 'seguridad', 'dano_perdida', 'otro']),
  description: z.string().trim().min(10, 'Describe lo ocurrido (mínimo 10 caracteres).').max(500),
})

export async function reportIncident(form: FormData): Promise<Result> {
  const parsed = incidentSchema.safeParse({ category: form.get('category'), description: form.get('description') })
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  const o = await owned(form)
  if (!o) return { error: 'No encontramos la reserva.' }
  const urgent = form.get('urgent') === 'on'
  const { error } = await o.supabase.from('support_tickets').insert({
    booking_id: o.booking.id, category: parsed.data.category, description: parsed.data.description, urgent,
  })
  if (error) return { error: 'No pudimos enviar el reporte. Inténtalo de nuevo.' }
  return {
    notice: urgent
      ? 'Reporte urgente enviado. Si estás en peligro, llama al 105.'
      : 'Reporte enviado. Nuestro equipo de soporte lo revisará.',
  }
}
