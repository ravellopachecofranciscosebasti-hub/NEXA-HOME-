import Link from 'next/link'
import { redirect } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import { createClient } from '@/lib/supabase/server'
import { fmtDay, money } from '@/lib/booking'
import { SLOTS } from '@/lib/search'

export const dynamic = 'force-dynamic'

export default async function MisReservas() {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims?.sub) redirect('/login?next=/mis-reservas')

  const { data: bookings } = await supabase
    .from('bookings')
    .select('id, status, scheduled_date, slot, price_breakdown, terms_snapshot')
    .order('scheduled_date', { ascending: false })

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-md space-y-4 px-4 pb-12 pt-5">
        <h1 className="text-xl font-bold text-slate-900">Mis reservas</h1>

        {!bookings || bookings.length === 0 ? (
          <div className="rounded-3xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-200">
            Aún no tienes reservas. Explora asistentes verificados para agendar tu primer servicio.
          </div>
        ) : (
          <ul className="space-y-3">
            {bookings.map((b) => {
              const t = b.terms_snapshot as {
                service: { name: string }
                assistant: { display_name: string }
              }
              const slot = SLOTS.find((s) => s.slug === b.slot)
              return (
                <li key={b.id}>
                  <Link
                    href={`/reserva/${b.id}`}
                    className="block rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 transition hover:ring-blue-700"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-slate-900">{t.service.name}</p>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                        {b.status === 'confirmed' ? 'Confirmada' : b.status === 'in_progress' ? 'En curso' : b.status === 'completed' ? 'Finalizada' : 'Cancelada'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Con {t.assistant.display_name} · <span className="capitalize">{fmtDay(b.scheduled_date)}</span> ({slot?.name})
                    </p>
                    <p className="mt-2 text-sm font-bold text-slate-900">{money(b.price_breakdown.total)}</p>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </main>
    </>
  )
}
