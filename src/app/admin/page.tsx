import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getSuperAdmin } from '@/lib/admin-auth'
import { setAssistantStatus } from './actions'

export default async function AdminPage() {
  const session = await getSuperAdmin()
  if (!session) {
    redirect('/')
  }

  const { admin } = session

  const { data: assistants } = await admin
    .from('assistants')
    .select('id, user_id, display_name, years_experience, bio, status')

  const list = assistants ?? []
  const pending = list.filter((a) => a.status === 'pending')
  const active = list.filter((a) => a.status === 'active')
  const suspended = list.filter((a) => a.status === 'suspended')

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-slate-900 text-white px-4 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-bold text-emerald-400 text-lg">Nexa Home</span>
            <span className="text-xs font-semibold bg-amber-500/20 text-amber-300 px-2.5 py-0.5 rounded-full">
              SUPER ADMIN
            </span>
          </div>
          <Link
            href="/"
            className="text-sm bg-white text-slate-900 font-medium px-3 py-1.5 rounded-lg hover:bg-slate-100"
          >
            Volver al inicio
          </Link>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 mt-6 space-y-8">
        {/* 1. Solicitudes pendientes */}
        <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900">
              Solicitudes por aprobar ({pending.length})
            </h2>
            <span className="text-xs font-medium bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full">
              Pendientes
            </span>
          </div>

          {pending.length === 0 ? (
            <p className="text-sm text-slate-500">No hay solicitudes pendientes en este momento.</p>
          ) : (
            <div className="space-y-4">
              {pending.map((item) => (
                <div
                  key={item.id}
                  className="border border-slate-200 rounded-xl p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">{item.display_name}</h3>
                      <p className="text-xs text-slate-500">
                        Experiencia: {item.years_experience} año(s)
                      </p>
                    </div>
                  </div>

                  {item.bio && (
                    <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-lg">
                      {item.bio}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <form action={setAssistantStatus}>
                      <input type="hidden" name="assistantId" value={item.id} />
                      <input type="hidden" name="status" value="active" />
                      <button
                        type="submit"
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition"
                      >
                        Aprobar y activar
                      </button>
                    </form>

                    <form action={setAssistantStatus}>
                      <input type="hidden" name="assistantId" value={item.id} />
                      <input type="hidden" name="status" value="suspended" />
                      <input type="hidden" name="reason" value="Solicitud rechazada en revisión" />
                      <button
                        type="submit"
                        className="bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-medium px-4 py-2 rounded-xl transition"
                      >
                        Rechazar
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 2. Asistentes activos */}
        <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900">
              Asistentes activos ({active.length})
            </h2>
            <span className="text-xs font-medium bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full">
              Operativos
            </span>
          </div>

          {active.length === 0 ? (
            <p className="text-sm text-slate-500">Aún no hay asistentes activos.</p>
          ) : (
            <div className="space-y-3">
              {active.map((item) => (
                <div
                  key={item.id}
                  className="border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <h3 className="font-semibold text-slate-900">{item.display_name}</h3>
                    <p className="text-xs text-slate-500">
                      {item.years_experience} año(s) de experiencia
                    </p>
                  </div>

                  <form action={setAssistantStatus} className="flex items-center gap-2">
                    <input type="hidden" name="assistantId" value={item.id} />
                    <input type="hidden" name="status" value="suspended" />
                    <input
                      type="text"
                      name="reason"
                      placeholder="Motivo de baja..."
                      className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-700"
                    />
                    <button
                      type="submit"
                      className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3 py-2 rounded-lg transition"
                    >
                      Suspender
                    </button>
                  </form>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. Suspendidos / Rechazados */}
        {suspended.length > 0 && (
          <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              Suspendidos / Rechazados ({suspended.length})
            </h2>
            <div className="space-y-3">
              {suspended.map((item) => (
                <div
                  key={item.id}
                  className="border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <h3 className="font-semibold text-slate-700">{item.display_name}</h3>
                    <p className="text-xs text-rose-600">Estado: Suspendido</p>
                  </div>

                  <form action={setAssistantStatus}>
                    <input type="hidden" name="assistantId" value={item.id} />
                    <input type="hidden" name="status" value="active" />
                    <input type="hidden" name="reason" value="Reactivado por administrador" />
                    <button
                      type="submit"
                      className="bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold px-3 py-2 rounded-lg transition"
                    >
                      Reactivar
                    </button>
                  </form>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  )
}