import Link from 'next/link'
import { redirect } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import { CATEGORIES, SLOTS, searchSchema } from '@/lib/search'
import { fmtDay, fmtShort, money, type AssistantCard } from '@/lib/booking'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }
const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

const ORDER = ['dni', 'antecedentes_policiales', 'antecedentes_penales', 'referencias']
const LABEL: Record<string, string> = {
  dni: 'DNI validado',
  antecedentes_policiales: 'Antecedentes policiales vigentes',
  antecedentes_penales: 'Antecedentes penales vigentes',
  referencias: 'Referencias revisadas',
}
const CHIP: Record<string, string> = {
  dni: 'DNI', antecedentes_policiales: 'Policiales', antecedentes_penales: 'Penales', referencias: 'Referencias',
}

export default async function Asistentes({ searchParams }: Props) {
  const sp = await searchParams
  const parsed = searchSchema.safeParse({
    servicio: one(sp.servicio), distrito: one(sp.distrito), fecha: one(sp.fecha), bloque: one(sp.bloque),
  })
  if (!parsed.success) redirect('/')
  const q = parsed.data

  const supabase = await createClient()
  const { data: district } = await supabase
    .from('districts').select('name').eq('slug', q.distrito).eq('is_active', true).maybeSingle()
  if (!district) redirect('/')

  const { data } = await supabase.rpc('assistant_cards', { p_service: q.servicio, p_district: q.distrito })
  const cards = (Array.isArray(data) ? data : []) as AssistantCard[]

  const servicio = CATEGORIES.find((c) => c.slug === q.servicio)?.name
  const slot = SLOTS.find((s) => s.slug === q.bloque)
  const href = (id: string) => `/reservar?${new URLSearchParams({ asistente: id, ...q }).toString()}`

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-md space-y-4 px-4 pb-12 pt-5">
        <Link href="/" className="text-sm font-medium text-blue-800 hover:underline">← Cambiar búsqueda</Link>
        <section>
          <h1 className="text-xl font-bold text-slate-900">Asistentes verificados</h1>
          <p className="mt-1 text-sm text-slate-600">
            {servicio} en {district.name} · <span className="capitalize">{fmtDay(q.fecha)}</span> · {slot?.name} {slot?.time}
          </p>
        </section>

        {cards.length === 0 && (
          <p className="rounded-2xl bg-white p-4 text-sm text-slate-700 ring-1 ring-slate-200">
            Por ahora no hay asistentes verificados disponibles para esta búsqueda. Prueba con otro distrito o servicio.
          </p>
        )}

        <ul className="space-y-4">
          {cards.map((c) => {
            const vs = ORDER.map((t) => c.verifications.find((v) => v.type === t)).filter(Boolean) as AssistantCard['verifications']
            return (
              <li key={c.id} className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                <div className="flex items-start gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xl font-bold text-blue-800">
                    {c.display_name[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-bold text-slate-900">{c.display_name}</p>
                    <p className="text-sm text-slate-600">
                      <span className="font-semibold text-amber-600">★ {Number(c.rating_avg).toFixed(1)}</span> ·{' '}
                      {c.rating_count} servicios
                    </p>
                    <p className="text-xs text-slate-500">{c.years_experience} años de experiencia</p>
                  </div>
                  <p className="text-right text-lg font-bold text-slate-900">
                    {money(c.hourly_rate)}
                    <span className="block text-xs font-normal text-slate-500">por hora</span>
                  </p>
                </div>

                <ul className="mt-3 flex flex-wrap gap-2">
                  {vs.filter((v) => v.valid).map((v) => (
                    <li key={v.type} className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                      ✓ {CHIP[v.type]}
                    </li>
                  ))}
                </ul>

                <details className="mt-3 rounded-2xl bg-slate-50 p-3 text-sm">
                  <summary className="cursor-pointer font-semibold text-blue-800">Ver perfil de confianza</summary>
                  <div className="mt-3 space-y-4">
                    {c.bio && <p className="text-slate-700">{c.bio}</p>}
                    <ul className="space-y-2">
                      {vs.map((v) => (
                        <li key={v.type} className="flex items-start gap-2">
                          <span aria-hidden className={v.valid ? 'text-emerald-600' : 'text-red-600'}>{v.valid ? '✓' : '✕'}</span>
                          <span>
                            <span className="font-medium text-slate-900">{LABEL[v.type]}</span>
                            {v.verified_at && (
                              <span className="block text-xs text-slate-500">
                                {v.type.startsWith('antecedentes') ? 'Actualizado el ' : 'Verificado el '}
                                {fmtShort(v.verified_at)}
                              </span>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {c.reviews.length > 0 && (
                      <div>
                        <p className="mb-2 font-semibold text-slate-900">Comentarios verificados</p>
                        <ul className="space-y-2">
                          {c.reviews.map((r, i) => (
                            <li key={i} className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                              <p className="text-xs font-semibold text-amber-600">{'★'.repeat(r.rating)}</p>
                              {r.comment && <p className="mt-1 text-slate-700">{r.comment}</p>}
                              <p className="mt-1 text-xs text-slate-500">{r.author} · {fmtShort(r.created_at)}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </details>

                <Link
                  href={href(c.id)}
                  className="mt-4 block rounded-2xl bg-blue-700 px-4 py-3 text-center text-base font-semibold text-white transition hover:bg-blue-800"
                >
                  Seleccionar Asistente
                </Link>
              </li>
            )
          })}
        </ul>
      </main>
    </>
  )
}
