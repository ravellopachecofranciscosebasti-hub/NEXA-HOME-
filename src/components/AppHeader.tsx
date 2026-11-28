import Link from 'next/link'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { signOut } from '@/app/auth/actions'
import { switchMode, type AppMode } from '@/app/mode/actions'
import BottomNav from '@/components/BottomNav'

export default async function AppHeader() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims as Record<string, unknown> | undefined
  const userId = claims?.sub as string | undefined
  const email = (claims?.email as string | undefined)?.toLowerCase()
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const isSuperAdmin = Boolean(userId && email && adminEmail && email === adminEmail)

  const cookieStore = await cookies()
  const activeMode = (cookieStore.get('nexa_mode')?.value as AppMode | undefined) ?? 'client'

  let name: string | null = null
  let assistantStatus: string | null = null

  if (userId) {
    const [{ data: p }, { data: asst }] = await Promise.all([
      supabase.from('profiles').select('full_name').eq('id', userId).maybeSingle(),
      supabaseAdmin().from('assistants').select('id, status').eq('user_id', userId).maybeSingle(),
    ])
    name = p?.full_name ?? null
    assistantStatus = asst?.status ?? null
  }

  const isAssistantMode = Boolean(userId && activeMode === 'assistant')

  return (
    <>
      <header
        className={`sticky top-0 z-10 border-b backdrop-blur transition-colors ${
          isAssistantMode
            ? 'border-slate-800 bg-slate-900 text-white'
            : 'border-slate-200 bg-white/95 text-slate-900'
        }`}
      >
        <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <Link
              href={isAssistantMode ? '/asistente' : '/'}
              className={`text-lg font-bold tracking-tight ${
                isAssistantMode ? 'text-emerald-400' : 'text-blue-800'
              }`}
            >
              Nexa Home
            </Link>
            {isAssistantMode && (
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-500/40">
                Trabajador
              </span>
            )}
          </div>

          {userId ? (
            <div className="flex items-center gap-1.5">
              {isSuperAdmin && (
                <Link
                  href="/admin"
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
                    isAssistantMode
                      ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40 hover:bg-amber-500/30'
                      : 'bg-amber-100 text-amber-900 ring-1 ring-amber-300 hover:bg-amber-200'
                  }`}
                >
                  Admin
                </Link>
              )}

              <form action={switchMode.bind(null, isAssistantMode ? 'client' : 'assistant')}>
                <button
                  type="submit"
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                    isAssistantMode
                      ? 'bg-white text-slate-900 hover:bg-slate-100'
                      : assistantStatus === 'active'
                        ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {isAssistantMode
                    ? '⇄ Modo Cliente'
                    : assistantStatus === 'active'
                      ? '⇄ Modo Asistente'
                      : 'Ofrecer servicios'}
                </button>
              </form>

              <div className="hidden text-right leading-tight sm:block">
                <p className="text-xs font-semibold">{name?.split(' ')[0] ?? 'Cuenta'}</p>
              </div>

              <form action={signOut}>
                <button
                  type="submit"
                  className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                    isAssistantMode
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Salir
                </button>
              </form>
            </div>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Ingresar
            </Link>
          )}
        </div>
      </header>

      <BottomNav
        isLoggedIn={Boolean(userId)}
        activeMode={activeMode}
        isActiveAssistant={assistantStatus === 'active'}
      />
    </>
  )
}