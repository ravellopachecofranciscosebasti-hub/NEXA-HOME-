'use client'

import { useState, useTransition } from 'react'
import { signIn, signUp } from '@/app/auth/actions'
import { formToObject, signInSchema, signUpSchema } from '@/lib/validation'

type Mode = 'login' | 'register'
type SignupRole = 'client' | 'assistant'

const KEYS = ['full_name', 'email', 'password', 'role', 'accept', 'next']

const input =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/30'

const ROLES: { value: SignupRole; title: string; text: string }[] = [
  { value: 'client', title: 'Cliente', text: 'Busco ayuda en mi hogar' },
  { value: 'assistant', title: 'Asistente del Hogar', text: 'Ofrezco servicios' },
]

export default function LoginForm({ policyVersion, next }: { policyVersion: string; next: string }) {
  const [mode, setMode] = useState<Mode>('login')
  const [role, setRole] = useState<SignupRole>('client')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const raw = formToObject(fd, KEYS)
    const parsed = (mode === 'login' ? signInSchema : signUpSchema).safeParse(raw)
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }
    setError(null)
    setNotice(null)
    startTransition(async () => {
      const res = await (mode === 'login' ? signIn(fd) : signUp(fd)) // si todo sale bien, el servidor redirige
      if (res?.error) setError(res.error)
      else if (res?.notice) setNotice(res.notice)
    })
  }

  return (
    <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <div role="tablist" className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {(['login', 'register'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m)
              setError(null)
              setNotice(null)
            }}
            className={`rounded-lg px-3 py-2 transition ${mode === m ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-500'}`}
          >
            {m === 'login' ? 'Ingresar' : 'Registrarme'}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <input type="hidden" name="next" value={next} />

        {mode === 'register' && (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-slate-900">¿Cómo vas a usar Nexa Home?</legend>
              <div className="grid gap-3">
                {ROLES.map((r) => (
                  <label key={r.value} className="relative block">
                    <input
                      type="radio"
                      name="role"
                      value={r.value}
                      checked={role === r.value}
                      onChange={() => setRole(r.value)}
                      className="peer sr-only"
                    />
                    <span className="flex cursor-pointer flex-col rounded-2xl border border-slate-200 p-3 transition peer-checked:border-blue-700 peer-checked:bg-blue-50 peer-checked:ring-1 peer-checked:ring-blue-700 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600">
                      <span className="text-sm font-semibold text-slate-900">{r.title}</span>
                      <span className="text-xs text-slate-500">({r.text})</span>
                    </span>
                  </label>
                ))}
              </div>
              {role === 'assistant' && (
                <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Tu cuenta se crea primero como cliente. Para ofrecer servicios, nuestro equipo revisará tu
                  solicitud y verificará tu identidad y antecedentes antes de activarla.
                </p>
              )}
            </fieldset>

            <div>
              <label htmlFor="full_name" className="mb-2 block text-sm font-semibold text-slate-900">
                Nombre completo
              </label>
              <input
                id="full_name"
                name="full_name"
                type="text"
                autoComplete="name"
                maxLength={60}
                placeholder="Ej. María Pérez"
                className={input}
              />
            </div>
          </>
        )}

        <div>
          <label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-900">
            Correo electrónico
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={120}
            placeholder="tucorreo@ejemplo.com"
            className={input}
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-900">
            Contraseña
          </label>
          <div className="flex gap-2">
            <input
              id="password"
              name="password"
              type={showPw ? 'text' : 'password'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              maxLength={72}
              placeholder={mode === 'register' ? 'Mínimo 8 caracteres' : 'Tu contraseña'}
              className={input}
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="shrink-0 rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {showPw ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>
        </div>

        {mode === 'register' && (
          <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
            <input
              type="checkbox"
              name="accept"
              required
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-400 accent-blue-700"
            />
            <span>
              Autorizo de forma libre, previa, expresa, informada e inequívoca el tratamiento de mis datos
              personales por parte de Nexa Home para crear y gestionar mi cuenta, verificar la seguridad de los
              servicios y coordinar mis reservas, conforme a la Ley N.° 29733 y su Reglamento (D.S. 016-2024-JUS).
              Acepto también los Términos y Condiciones. Puedo ejercer mis derechos ARCO y revocar este
              consentimiento en cualquier momento. (Versión {policyVersion})
            </span>
          </label>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-2xl bg-blue-700 px-4 py-4 text-base font-semibold text-white transition hover:bg-blue-800 disabled:opacity-60"
        >
          {pending ? 'Procesando…' : mode === 'login' ? 'Ingresar' : 'Crear mi cuenta'}
        </button>
      </form>
    </div>
  )
}
