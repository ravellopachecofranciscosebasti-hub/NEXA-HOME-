'use server'
import { randomInt } from 'node:crypto'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { encrypt } from '@/lib/crypto'
import { searchSchema } from '@/lib/search'
import { CANCELLATION_POLICY, addressSchema } from '@/lib/booking'
import { UUID_RE, formToObject } from '@/lib/validation'

// Campos: asistente, servicio, distrito, fecha, bloque, direccion, referencia
export async function createBooking(form: FormData): Promise<{ error?: string }> {
  const raw = formToObject(form, ['asistente', 'servicio', 'distrito', 'fecha', 'bloque', 'direccion', 'referencia'])
  const search = searchSchema.safeParse(raw)
  if (!search.success) return { error: search.error.issues[0].message }
  if (!raw.asistente || !UUID_RE.test(raw.asistente)) return { error: 'Asistente inválido.' }
  const addr = addressSchema.safeParse(raw)
  if (!addr.success) return { error: addr.error.issues[0].message }

  // La identidad sale de la sesión, nunca del formulario
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return { error: 'Tu sesión expiró. Ingresa de nuevo.' }

  let bookingId: string
  try {
    const otp = String(randomInt(100000, 1000000)) // código de 6 dígitos
    const { data: id, error } = await supabaseAdmin().rpc('create_booking', {
      p_client_id: userId,
      p_assistant_id: raw.asistente,
      p_service: search.data.servicio,
      p_district: search.data.distrito,
      p_date: search.data.fecha,
      p_slot: search.data.bloque,
      p_address_enc: encrypt(addr.data.direccion),
      p_reference_enc: addr.data.referencia ? encrypt(addr.data.referencia) : null,
      p_otp_enc: encrypt(otp),
      p_policy: CANCELLATION_POLICY,
    })
    if (error || !id) {
      if (error?.code === '23505') return { error: 'Ese horario ya fue reservado. Elige otro horario u otra asistente.' }
      if (error?.message?.includes('asistente_no_disponible')) return { error: 'Esta asistente ya no está disponible.' }
      console.error('create_booking', error?.message)
      return { error: 'No pudimos registrar la reserva. Inténtalo de nuevo.' }
    }
    bookingId = id as string
  } catch (e) {
    console.error('createBooking', e instanceof Error ? e.message : e)
    return { error: 'No pudimos registrar la reserva. Revisa la configuración del servidor.' }
  }
  redirect(`/reserva/${bookingId}`)
}
