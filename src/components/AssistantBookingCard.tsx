'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { assistantCheckIn, assistantFinishService } from '@/app/asistente/actions'

type Props = {
  booking: {
    id: string
    status: 'confirmed' | 'in_progress' | 'completed' | 'cancelled'
    serviceName: string
    districtName: string
    dateText: string
    slotText: string
    address: string | null
    reference: string | null
    netEarnings: string
  }
}

export default function AssistantBookingCard({ booking }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const badge = {
    confirmed: { label: 'Confirmada · Esperando llegada', cls: 'bg-blue-100 text-blue-800' },
    in_progress: { label: 'En progreso', cls: 'bg-amber-100 text-amber-800' },
    completed: { label: 'Finalizada', cls: 'bg-emerald-100 text-emerald-800' },
    cancelled: { label: 'Cancelada', cls: 'bg-slate-100 text-slate-600' },
  }[booking.status]

  function handleCheckIn() {
    if (pending || code.length !== 6) return
    const fd = new FormData()
    fd.set('id', booking.id)
    fd.set('code', code)
    setMsg(null)
    startTransition(async () => {
      const res = await assistantCheckIn(fd)
      if (res.error) setMsg({ ok: false, text: res.error })
      else {
        setMsg({ ok: true, text: res.notice ?? 'Iniciado' })
        router.refresh()
      }
    })
  }

  function handleFinish() {
    if (pending) return
    const fd = new FormData()
    fd.set('id', booking.id)
    setMsg(null)
    startTransition(async () => {
      const res = await assistantFinishService(fd)
      if (res.error) setMsg({ ok: false, text: res.error })
      else {
        setMsg({ ok: true, text: res.notice ?? 'Finalizado' })
        router.refresh()
      }
    })
  }

  return (
    <article className="space-y-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">{booking.serviceName}</h2>
          <p className="text-xs text-slate-600">
            {booking.dateText} · {booking.slotText}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge.cls}`}>
          {badge.label}
        </span>
      </div>

      <div className="space-y-1.5 rounded-2xl bg-slate-50 p-3 text-sm">
        <div className="flex justify-between">
          <span className="text-slate-500">Distrito</span>
          <span className="font-semibold text-slate-900">{booking.districtName}</span>
        </div>
        {booking.address && (
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Dirección exacta</span>
            <span className="text-right font-semibold text-slate-900">
              {booking.address}
              {booking.reference ? ` (${booking.reference})` : ''}
            </span>
          </div>
        )}
        <div className="flex justify-between">
          <span className="text-slate-500">Tu ganancia neta</span>
          <span className="font-bold text-emerald-700">{booking.netEarnings}</span>
        </div>
      </div>

      {booking.status === 'confirmed' && (
        <div className="space-y-2 pt-1">
          <label className="block text-xs font-medium text-slate-700">
            Ingresa el código OTP de 6 dígitos que te dicta el cliente en puerta:
          </label>
          <div className="flex gap-2">
            <input
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-center text-lg font-bold tracking-[0.35em] text-slate-900 focus:border-blue-700 focus:outline-none"
            />
            <button
              type="button"
              disabled={pending || code.length !== 6}
              onClick={handleCheckIn}
              className="shrink-0 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {pending ? 'Validando...' : 'Iniciar'}
            </button>
          </div>
        </div>
      )}

      {booking.status === 'in_progress' && (
        <button
          type="button"
          disabled={pending}
          onClick={handleFinish}
          className="w-full rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {pending ? 'Finalizando...' : 'Finalizar trabajo'}
        </button>
      )}

      {msg && (
        <p className={`rounded-xl px-3 py-2 text-xs font-medium ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
          {msg.text}
        </p>
      )}
    </article>
  )
}