'use client'

import { useState, useTransition } from 'react'
import { createBooking } from '@/app/reservar/actions'
import { addressSchema } from '@/lib/booking'
import { formToObject } from '@/lib/validation'

const input =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/30'

export default function BookingForm({ params, total }: { params: Record<string, string>; total: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const parsed = addressSchema.safeParse(formToObject(fd, ['direccion', 'referencia']))
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }
    setError(null)
    startTransition(async () => {
      const res = await createBooking(fd) // si todo sale bien, el servidor redirige a la reserva
      if (res?.error) setError(res.error)
    })
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      {Object.entries(params).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}

      <h2 className="text-sm font-semibold text-slate-900">Dirección del servicio</h2>
      <div>
        <label htmlFor="direccion" className="mb-2 block text-sm text-slate-700">Dirección exacta</label>
        <input id="direccion" name="direccion" type="text" autoComplete="street-address" maxLength={160}
          placeholder="Av. / Calle, número, distrito" className={input} />
      </div>
      <div>
        <label htmlFor="referencia" className="mb-2 block text-sm text-slate-700">Referencia (opcional)</label>
        <input id="referencia" name="referencia" type="text" maxLength={120}
          placeholder="Piso, departamento, frente a…" className={input} />
      </div>
      <p className="rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-900">
        🔒 Tu dirección se guarda cifrada y permanece <strong>oculta para la asistente</strong> hasta que tu
        reserva esté confirmada y pagada.
      </p>
      <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
        Pago de demostración: no se realiza ningún cobro real.
      </p>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <button type="submit" disabled={pending}
        className="w-full rounded-2xl bg-blue-700 px-4 py-4 text-base font-semibold text-white transition hover:bg-blue-800 disabled:opacity-60">
        {pending ? 'Procesando…' : `Confirmar y Pagar · ${total}`}
      </button>
      <p className="text-center text-xs text-slate-500">Al confirmar aceptas la política de cancelación.</p>
    </form>
  )
}
