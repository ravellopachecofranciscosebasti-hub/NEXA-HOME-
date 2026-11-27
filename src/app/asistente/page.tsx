import { redirect } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import AssistantBookingCard from '@/components/AssistantBookingCard'
import AssistantApplyForm from '@/components/AssistantApplyForm'
import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { switchMode } from '@/app/mode/actions'
import { decrypt } from '@/lib/crypto'
import { fmtDay, money } from '@/lib/booking'
import { SLOTS } from '@/lib/search'

export const dynamic = 'force-dynamic'

function safeDecrypt(v?: string | null) {
  if (!v) return null
  try { return decrypt(v) } catch { return null }
}

export default async function AssistantDashboard() {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims?.sub
  if (!userId) redirect('/login?next=/asistente')

  const admin = supabaseAdmin()
  const [{ data: profile }, { data: assistant }] = await Promise.all([
    supabase.from('profiles').select('full_name').eq('id', userId).maybeSingle(),
    admin.from('assistants').select('id, display_name, rating_avg, rating_count, status').eq('user_id', userId).maybeSingle(),
  ])

  // ESTADO 1: Aún no ha postulado para ser asistente
  if (!assistant) {
    return (
      <>
        <AppHeader />
        <main className="mx-auto max-w-md space-y-4 px-4 pb-12 pt-5">
          <AssistantApplyForm defaultName={profile?.full_name} />
          <form action={switchMode.bind(null, 'client')} className="text-center">
            <button type="submit" className="text-sm font-medium text-blue-800 hover:underline">
              ← Volver a Modo Cliente
            </button>
          </form>
        </main>
      </>
    )
  }

  // ESTADO 2: Solicitud en revisión (pending) o suspendida (suspended)
  if (assistant.status !== 'active') {
    const isPending = assistant.status === 'pending'
    return (
      <>
        <AppHeader />
        <main className="mx-auto max-w-md space-y-4 px-4 pb-12 pt-6">
          <div className="space-y-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <span
              className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${
                isPending ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-700'
              }`}
            >
              {isPending ? 'Verificación en proceso' : 'Cuenta suspendida'}
            </span>

            <h1 className="text-xl font-bold text-slate-900">
              {isPending ? `Hola ${assistant.display_name}, estamos revisando tu perfil` : 'Acceso restringido'}
            </h1>

            <p className="text-sm text-slate-600">
              {isPending
                ? 'Para garantizar la seguridad de los hogares en Lima, nuestro equipo está validando tu identidad y antecedentes. Mientras tanto puedes seguir usando Nexa Home como cliente.'
                : 'Tu perfil de asistente se encuentra suspendido temporalmente. Comunícate con soporte para más detalles.'}
            </p>

            {isPending && (
              <ul className="space-y-2 rounded-2xl bg-slate-50 p-4 text-xs text-slate-700">
                <li className="flex items-center gap-2">⏳ Validación de DNI</li>
                <li className="flex items-center gap-2">⏳ Antecedentes policiales y penales</li>
                <li className="flex items-center gap-2">⏳ Revisión de referencias</li>
              </ul>
            )}

            <form action={switchMode.bind(null, 'client')}>
              <button
                type="submit"
                className="w-full rounded-2xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Volver a Modo Cliente
              </button>
            </form>
          </div>
        </main>
      </>
    )
  }

  // ESTADO 3: Asistente activo ('active') -> Panel operativo
  const { data: rows } = await admin
    .from('bookings')
    .select('id, status, scheduled_date, slot, price_breakdown, terms_snapshot')
    .eq('assistant_id', assistant.id)
    .order('scheduled_date', { ascending: false })

  const bookingIds = (rows ?? []).map((r) => r.id)
  const { data: addresses } = bookingIds.length
    ? await admin.from('booking_addresses').select('booking_id, address_enc, reference_enc').in('booking_id', bookingIds)
    : { data: [] }

  const addrMap = new Map((addresses ?? []).map((a) => [a.booking_id, a]))

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-md space-y-4 px-4 pb-12 pt-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Panel Operativo
          </span>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
            ★ {assistant.rating_avg} ({assistant.rating_count})
          </span>
        </div>

        <div>
          <h1 className="text-xl font-bold text-slate-900">Hola, {assistant.display_name}</h1>
          <p className="mt-1 text-sm text-slate-600">
            Gestiona tus servicios confirmados, valida el ingreso con OTP y cierra tu jornada.
          </p>
        </div>

        {!rows || rows.length === 0 ? (
          <div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-200">
            Aún no tienes servicios asignados. Cuando un cliente te reserve, aparecerá aquí.
          </div>
        ) : (
          <div className="space-y-4">
            {rows.map((b) => {
              const t = b.terms_snapshot as {
                service: { name: string }
                district: { name: string }
              }
              const price = b.price_breakdown as { subtotal: number }
              const slot = SLOTS.find((s) => s.slug === b.slot)
              const addr = addrMap.get(b.id)

              return (
                <AssistantBookingCard
                  key={b.id}
                  booking={{
                    id: b.id,
                    status: b.status,
                    serviceName: t.service.name,
                    districtName: t.district.name,
                    dateText: fmtDay(b.scheduled_date),
                    slotText: `${slot?.name ?? b.slot} ${slot?.time ?? ''}`,
                    address: safeDecrypt(addr?.address_enc),
                    reference: safeDecrypt(addr?.reference_enc),
                    netEarnings: money(price.subtotal),
                  }}
                />
              )
            })}
          </div>
        )}
      </main>
    </>
  )
}