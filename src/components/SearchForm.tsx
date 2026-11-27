'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CATEGORIES, SLOTS, searchSchema } from '@/lib/search'

type District = { slug: string; name: string }
type Props = { districts: District[]; minDate: string; maxDate: string }

const field =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/30'

export default function SearchForm({ districts, minDate, maxDate }: Props) {
  const router = useRouter()
  const [servicio, setServicio] = useState('')
  const [distrito, setDistrito] = useState('')
  const [fecha, setFecha] = useState('')
  const [bloque, setBloque] = useState('')
  const [error, setError] = useState<string | null>(null)

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const parsed = searchSchema.safeParse({ servicio, distrito, fecha, bloque })
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }
    if (!districts.some((d) => d.slug === parsed.data.distrito)) {
      setError('Elige un distrito de la lista.')
      return
    }
    setError(null)
    // Solo viajan identificadores y una fecha: nada sensible en la URL
    router.push(`/asistentes?${new URLSearchParams(parsed.data).toString()}`)
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-6 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200"
    >
      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-slate-900">1. ¿Qué servicio necesitas?</legend>
        <div className="grid grid-cols-2 gap-3">
          {CATEGORIES.map((c) => (
            <label key={c.slug} className="relative block">
              <input
                type="radio"
                name="servicio"
                value={c.slug}
                disabled={!c.enabled}
                checked={servicio === c.slug}
                onChange={() => setServicio(c.slug)}
                className="peer sr-only"
              />
              <span
                className={`flex h-full flex-col gap-1 rounded-2xl border p-3 transition peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 ${
                  c.enabled
                    ? 'cursor-pointer border-slate-200 bg-white peer-checked:border-blue-700 peer-checked:bg-blue-50 peer-checked:ring-1 peer-checked:ring-blue-700'
                    : 'cursor-not-allowed border-dashed border-slate-200 bg-slate-50 text-slate-400'
                }`}
              >
                <span className="text-sm font-semibold">{c.name}</span>
                <span className="text-xs">{c.enabled ? c.hint : 'Próximamente'}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="distrito" className="mb-2 block text-sm font-semibold text-slate-900">
          2. ¿En qué distrito?
        </label>
        <select
          id="distrito"
          value={distrito}
          onChange={(e) => setDistrito(e.target.value)}
          className={field}
        >
          <option value="">Selecciona tu distrito</option>
          {districts.map((d) => (
            <option key={d.slug} value={d.slug}>
              {d.name}
            </option>
          ))}
        </select>
        {districts.length === 0 && (
          <p className="mt-2 text-xs text-amber-700">
            Aún no hay distritos activos. Ejecuta la migración 20261121000000 en Supabase.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="fecha" className="mb-2 block text-sm font-semibold text-slate-900">
          3. ¿Qué día?
        </label>
        <input
          id="fecha"
          type="date"
          min={minDate}
          max={maxDate}
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className={field}
        />
      </div>

      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-slate-900">4. ¿En qué horario?</legend>
        <div className="grid grid-cols-2 gap-3">
          {SLOTS.map((s) => (
            <label key={s.slug} className="relative block">
              <input
                type="radio"
                name="bloque"
                value={s.slug}
                checked={bloque === s.slug}
                onChange={() => setBloque(s.slug)}
                className="peer sr-only"
              />
              <span className="flex cursor-pointer flex-col rounded-2xl border border-slate-200 bg-white p-3 transition peer-checked:border-blue-700 peer-checked:bg-blue-50 peer-checked:ring-1 peer-checked:ring-blue-700 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600">
                <span className="text-sm font-semibold text-slate-900">{s.name}</span>
                <span className="text-xs text-slate-500">{s.time}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="w-full rounded-2xl bg-blue-700 px-4 py-4 text-base font-semibold text-white shadow-sm transition hover:bg-blue-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
      >
        Buscar Asistentes Verificados
      </button>
    </form>
  )
}
