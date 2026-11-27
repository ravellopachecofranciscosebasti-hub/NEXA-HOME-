import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import BookingActions from '@/components/BookingActions'
import { SLOTS, addDays, dateRange } from '@/lib/search'
import { fmtDay, fmtShort, money } from '@/lib/booking'
import { decrypt } from '@/lib/crypto'
import { UUID_RE } from '@/lib/validation'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ id: string }> }

function safeDecrypt(v?: string | null) {
  if (!v) return null
  try { return decrypt(v) } catch { return null }
}

export default async function Reserva({ params }: Props) {
  const { id } = await params
  if (!UUID_RE.test(id)) notFound()

  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims) redirect(`/login?next=${encodeURIComponent(`/reserva/${id}`)}`)

  // RLS: solo devuelve la reserva si es de este usuario
  const { data: b } = await supabase
    .from('bookings')
    .select('id, status, scheduled_date, slot, assistant_id, price_breakdown, terms_snapshot, checked_in_at')
    .eq('id', id)
    .maybeSingle()
  if (!b) notFound()

  const [{ data: otp }, { data: addr }, { data: review }, { data: fav }] = await Promise.all([
    supabase.from('booking_otps').select('code_enc, used_at').eq('booking_id', id).eq('purpose', 'checkin').maybeSingle(),
    supabase.from('booking_addresses').select('address_enc, reference_enc').eq('booking_id', id).maybeSingle(),
    supabase.from('assistant_reviews').select('rating, comment').eq('booking_id', id).maybeSingle(),
    supabase.from('favorites').select('assistant_id').eq('assistant_id', b.assistant_id).maybeSingle(),
  ])

  const t = b.terms_snapshot as {
    service: { slug: string; name: string }
    assistant: { display_name: string }
    district: { slug: string; name: string }
  }
  const slot = SLOTS.find((s) => s.slug === b.slot)
  const code = b.status === 'confirmed' && otp && !otp.used_at ? safeDecrypt(otp.code_enc) : null
  const address = safeDecrypt(addr?.address_enc)
  const reference = safeDecrypt(addr?.reference_enc)

  const steps = [
    { label: 'Asistente asignada', done: true },
    { label: 'Check-in con código OTP', done: !!b.checked_in_at },
    { label: 'Servicio en progreso', done: b.status === 'completed' },
    { label: 'Servicio finalizado', done: b.status === 'completed' },
  ]
  const current = steps.findIndex((s) => !s.done)

  // "Repetir servicio": misma asistente y servicio, una semana después (dentro del rango permitido)
  const { min, max } = dateRange()
  let again = addDays(b.scheduled_date, 7)
  if (again > max) again = max
  if (again < min) again = min
  const repeatHref = `/reservar?${new URLSearchParams({
    asistente: b.assistant_id, servicio: t.service.slug, distrito: t.district.slug, fecha: again, bloque: b.slot,
  }).toString()}`

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-md space-y-4 px-4 pb-12 pt-5">
        <Link href="/" className="text-sm font-medium text-blue-800 hover:underline">← Inicio</Link>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Seguimiento de tu servicio</h1>
          <p className="mt-1 text-sm text-slate-600">
            {t.service.name} con {t.assistant.display_name} · <span className="capitalize">{fmtDay(b.scheduled_date)}</span> · {slot?.name} {slot?.time}
          </p>
        </div>

        <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <ol className="space-y-4">
            {steps.map((s, i) => (
              <li key={s.label} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    s.done ? 'bg-blue-700 text-white' : i === current ? 'bg-blue-100 text-blue-800 ring-2 ring-blue-700' : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {s.done ? '✓' : i + 1}
                </span>
                <span className={`text-sm ${s.done ? 'font-semibold text-slate-900' : i === current ? 'font-semibold text-blue-800' : 'text-slate-400'}`}>
                  {s.label}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {code && (
          <section className="rounded-3xl bg-blue-700 p-5 text-center text-white shadow-sm">
            <p className="text-sm font-medium text-blue-100">Tu código de ingreso (OTP)</p>
            <p className="my-2 text-4xl font-bold tracking-[0.35em]">{code}</p>
            <p className="text-xs text-blue-100">
              Compártelo solo con la asistente cuando llegue a tu puerta. Es de un solo uso.
            </p>
          </section>
        )}
        {b.checked_in_at && (
          <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            ✓ Check-in validado el {fmtShort(b.checked_in_at)}.
          </p>
        )}

        <section className="space-y-2 rounded-3xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-200">
          <div className="flex justify-between"><span className="text-slate-500">Distrito</span><span className="font-semibold">{t.district.name}</span></div>
          {address && (
            <div className="flex justify-between gap-4"><span className="text-slate-500">Dirección</span>
              <span className="text-right font-semibold">{address}{reference ? ` (${reference})` : ''}</span></div>
          )}
          <div className="flex justify-between"><span className="text-slate-500">Pago</span><span className="font-semibold">{money(b.price_breakdown.total)} (demostración)</span></div>
          <p className="pt-1 text-xs text-slate-500">
            Tu dirección se comparte con la asistente solo porque la reserva está confirmada y pagada.
          </p>
        </section>

        <BookingActions
          bookingId={b.id}
          status={b.status}
          review={review ? { rating: review.rating, comment: review.comment } : null}
          isFavorite={!!fav}
          repeatHref={repeatHref}
        />
      </main>
    </>
  )
}
