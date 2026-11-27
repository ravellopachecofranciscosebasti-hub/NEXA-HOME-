'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { applyAsAssistant } from '@/app/asistente/actions'

const input =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/30'

export default function AssistantApplyForm({ defaultName }: { defaultName?: string | null }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setError(null)
    startTransition(async () => {
      const res = await applyAsAssistant(fd)
      if (res.error) setError(res.error)
      else router.refresh()
    })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Postula como Asistente del Hogar</h2>
        <p className="mt-1 text-xs text-slate-600">
          Completa tu perfil profesional. Verificaremos tu identidad y antecedentes antes de habilitarte para recibir reservas.
        </p>
      </div>

      <div>
        <label htmlFor="display_name" className="mb-1.5 block text-sm font-semibold text-slate-900">
          Nombre para mostrar a clientes
        </label>
        <input
          id="display_name"
          name="display_name"
          type="text"
          defaultValue={defaultName ?? ''}
          maxLength={60}
          placeholder="Ej. María P."
          className={input}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="dni" className="mb-1.5 block text-sm font-semibold text-slate-900">
            Número de DNI
          </label>
          <input
            id="dni"
            name="dni"
            inputMode="numeric"
            maxLength={8}
            placeholder="8 dígitos"
            className={input}
          />
        </div>

        <div>
          <label htmlFor="years_experience" className="mb-1.5 block text-sm font-semibold text-slate-900">
            Años de experiencia
          </label>
          <input
            id="years_experience"
            name="years_experience"
            type="number"
            min={0}
            max={50}
            defaultValue={1}
            className={input}
          />
        </div>
      </div>

      <div>
        <label htmlFor="bio" className="mb-1.5 block text-sm font-semibold text-slate-900">
          Sobre tu experiencia
        </label>
        <textarea
          id="bio"
          name="bio"
          rows={3}
          maxLength={400}
          placeholder="Describe los servicios que dominas (limpieza profunda, planchado, cuidado de superficies, etc.)"
          className={input}
        />
      </div>

      <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
        <input
          type="checkbox"
          name="has_clean_record"
          className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-400 accent-blue-700"
        />
        <span>
          Declaro que cuento con DNI vigente y certificados de antecedentes policiales y penales sin observaciones para presentarlos en la validación.
        </span>
      </label>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-2xl bg-emerald-600 px-4 py-3.5 text-base font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
      >
        {pending ? 'Enviando solicitud…' : 'Enviar solicitud de verificación'}
      </button>
    </form>
  )
}