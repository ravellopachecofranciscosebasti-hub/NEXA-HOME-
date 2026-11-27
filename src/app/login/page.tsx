import Link from 'next/link'
import { redirect } from 'next/navigation'
import LoginForm from '@/components/LoginForm'
import { createClient } from '@/lib/supabase/server'
import { safeNext } from '@/lib/validation'

// Dinámica: necesaria para que la CSP con nonce se aplique a los scripts
export const dynamic = 'force-dynamic'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function LoginPage({ searchParams }: Props) {
  const sp = await searchParams
  const next = safeNext(typeof sp.next === 'string' ? sp.next : undefined)

  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (data?.claims) redirect(next)

  const policyVersion = process.env.POLICY_VERSION ?? '2026-11'

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 py-6">
      <Link href="/" className="text-sm font-medium text-blue-800 hover:underline">
        ← Volver al inicio
      </Link>
      <div className="mb-6 mt-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Bienvenido a Nexa Home</h1>
        <p className="mt-1 text-sm text-slate-600">Ingresa o crea tu cuenta con tu correo.</p>
      </div>
      <LoginForm policyVersion={policyVersion} next={next} />
    </main>
  )
}
