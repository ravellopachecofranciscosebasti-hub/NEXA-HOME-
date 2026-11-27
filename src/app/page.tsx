import AppHeader from '@/components/AppHeader'
import SearchForm from '@/components/SearchForm'
import { dateRange } from '@/lib/search'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const TRUST = ['Identidad (DNI) verificada', 'Antecedentes vigentes', 'Referencias revisadas']

export default async function Home() {
  const supabase = await createClient()
  const { data: districts } = await supabase
    .from('districts')
    .select('slug, name')
    .eq('is_active', true)
    .order('name')
  const { min, max } = dateRange()

  return (
    <>
      <AppHeader />
      <main className="mx-auto max-w-md space-y-6 px-4 pb-12 pt-6">
        <section>
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-slate-900">
            Tu hogar atendido por personas verificadas
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Reserva limpieza o lavado y planchado en Lima, con precio claro antes de pagar.
          </p>
        </section>

        <SearchForm districts={districts ?? []} minDate={min} maxDate={max} />

        <ul className="space-y-2 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
          {TRUST.map((t) => (
            <li key={t} className="flex items-center gap-2">
              <span aria-hidden className="font-bold">✓</span>
              {t}
            </li>
          ))}
        </ul>
      </main>
    </>
  )
}
