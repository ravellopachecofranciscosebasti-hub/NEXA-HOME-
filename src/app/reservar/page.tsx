import Link from 'next/link'
import { redirect } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import BookingForm from '@/components/BookingForm'
import { SLOTS, searchSchema } from '@/lib/search'
import { CANCELLATION_POLICY, computePrice, fmtDay, money, type AssistantCard } from '@/lib/booking'
import { UUID_RE } from '@/lib/validation'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }
const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

export default async function Reservar({ searchParams }: Props) {
  const sp = await searchParams
  const parsed = searchSchema.safeParse({
    servicio: one(sp.servicio), distrito: one(sp.distrito), fecha: one(sp.fecha), bloque: one(sp.bloque),
  })
  const asistente = one(sp.asistente)
  if (!parsed.success || !asistente || !UUID_RE.test(asistente)) redirect('/')
  const q = parsed.data
  const params = { asistente, ...q }

  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims) {
    redirect(`/login?next=${encodeURIComponent(`/reservar?${new URLSearchParams(params).toString()}`)}`)
  }

  const [{ data: service }, { data: district }, { data: cards }] = await Promise.all([
    supabase.from('services')
      .select('slug, name, duration_min, tasks, supplies_note, protection_fee_pct')
      .eq('slug', q.servicio).eq('is_active', true).maybeSingle(),
    supabase.from('districts').select('name').eq('slug', q.distrito).eq('is_active', true).maybeSingle(),
    supabase.rpc('assistant_cards', { p_service: q.servicio, p_district: q.distrito }),
  ])
  const card = ((Array.isArray(cards) ? cards : []) as AssistantCard[]).find((c) => c.id === asistente)
  if (!service || !district || !card) {
    redirect(`/asistentes?${new URLSearchParams(q).toString()}`)
  }

  const price = computePrice(Number(card.hourly_rate), service.duration_min, Number(service.protection_fee_pct))
  const slot = SLOTS.find((s) => s.slug === q.bloque)
  const tasks = service.tasks as string[]
  const row = 'flex items-start justify-between gap-4 py-2 text-sm'

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-md space-y-4 px-4 pb-12 pt-5">
        <Link
          href={`/asistentes?${new URLSearchParams(q).toString()}`}
          className="text-sm font-medium text-blue-800 hover:underline"
        >
          ← Cambiar asistente
        </Link>
        <h1 className="text-xl font-bold text-slate-900">Confirma tu reserva</h1>

        <section className="divide-y divide-slate-100 rounded-3xl bg-white px-4 py-2 shadow-sm ring-1 ring-slate-200">
          <div className={row}><span className="text-slate-500">Servicio</span><span className="font-semibold text-slate-900">{service.name}</span></div>
          <div className={row}><span className="text-slate-500">Asistente</span><span className="text-right font-semibold text-slate-900">{card.display_name}<span className="block text-xs font-normal text-amber-600">★ {Number(card.rating_avg).toFixed(1)}</span></span></div>
          <div className={row}><span className="text-slate-500">Distrito</span><span className="font-semibold text-slate-900">{district.name}</span></div>
          <div className={row}><span className="text-slate-500">Fecha</span><span className="font-semibold capitalize text-slate-900">{fmtDay(q.fecha)}</span></div>
          <div className={row}><span className="text-slate-500">Horario</span><span className="font-semibold text-slate-900">{slot?.name} {slot?.time}</span></div>
          <div className={row}><span className="text-slate-500">Duración</span><span className="font-semibold text-slate-900">{price.hours} horas</span></div>
        </section>

        <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <h2 className="mb-2 text-sm font-semibold text-slate-900">Tareas incluidas</h2>
          <ul className="space-y-1.5 text-sm text-slate-700">
            {tasks.map((t) => (
              <li key={t} className="flex gap-2"><span aria-hidden className="text-emerald-600">✓</span>{t}</li>
            ))}
          </ul>
          {service.supplies_note && <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{service.supplies_note}</p>}
        </section>

        <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <h2 className="mb-2 text-sm font-semibold text-slate-900">Precio final</h2>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-slate-600">{money(card.hourly_rate)} × {price.hours} h</dt><dd>{money(price.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Tarifa de protección y soporte ({price.feePct} %)</dt><dd>{money(price.fee)}</dd></div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900"><dt>Total a pagar</dt><dd>{money(price.total)}</dd></div>
          </dl>
        </section>

        <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <h2 className="mb-2 text-sm font-semibold text-slate-900">Política de cancelación</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
            {CANCELLATION_POLICY.rules.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </section>

        <BookingForm params={params} total={money(price.total)} />
      </main>
    </>
  )
}
