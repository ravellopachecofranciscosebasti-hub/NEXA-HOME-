'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { checkIn, finishService, reportIncident, submitReview, toggleFavorite } from '@/app/reserva/actions'

type Result = { error?: string; notice?: string }
type Props = {
  bookingId: string
  status: 'confirmed' | 'in_progress' | 'completed' | 'cancelled'
  review: { rating: number; comment: string | null } | null
  isFavorite: boolean
  repeatHref: string
}

const field =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/30'
const card = 'space-y-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200'
const primary =
  'w-full rounded-2xl bg-blue-700 px-4 py-4 text-base font-semibold text-white transition hover:bg-blue-800 disabled:opacity-60'

export default function BookingActions({ bookingId, status, review, isFavorite, repeatHref }: Props) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [arrived, setArrived] = useState(false)
  const [code, setCode] = useState('')
  const [stars, setStars] = useState(0)
  const [comment, setComment] = useState('')
  const [category, setCategory] = useState('no_llego')
  const [description, setDescription] = useState('')
  const [urgent, setUrgent] = useState(false)

  function run(build: (fd: FormData) => Promise<Result>, extra: Record<string, string> = {}) {
    const fd = new FormData()
    fd.set('id', bookingId)
    for (const [k, v] of Object.entries(extra)) fd.set(k, v)
    setMsg(null)
    startTransition(async () => {
      const res = await build(fd)
      if (res.error) setMsg({ ok: false, text: res.error })
      else {
        if (res.notice) setMsg({ ok: true, text: res.notice })
        router.refresh()
      }
    })
  }

  return (
    <div className="space-y-4">
      {status === 'confirmed' && (
        <section className={card}>
          <h2 className="text-sm font-semibold text-slate-900">Modo demostración</h2>
          {!arrived ? (
            <button type="button" onClick={() => setArrived(true)} className={primary}>
              Simular llegada y validar OTP
            </button>
          ) : (
            <>
              <p className="text-sm text-slate-600">
                La asistente llegó a tu puerta y te pide el código. Escríbelo aquí como lo haría ella.
              </p>
              <input
                inputMode="numeric" maxLength={6} value={code} aria-label="Código de 6 dígitos"
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className={`${field} text-center text-2xl tracking-[0.4em]`}
              />
              <button type="button" disabled={pending || code.length !== 6} onClick={() => run(checkIn, { code })} className={primary}>
                {pending ? 'Validando…' : 'Validar código'}
              </button>
            </>
          )}
        </section>
      )}

      {status === 'in_progress' && (
        <section className={card}>
          <h2 className="text-sm font-semibold text-slate-900">Modo demostración</h2>
          <p className="text-sm text-slate-600">El servicio está en curso.</p>
          <button type="button" disabled={pending} onClick={() => run(finishService)} className={primary}>
            Simular fin del servicio
          </button>
        </section>
      )}

      {status === 'completed' && (
        <section className={card}>
          <h2 className="text-sm font-semibold text-slate-900">¿Cómo fue el servicio?</h2>
          {review ? (
            <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              <p className="font-semibold text-amber-600">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</p>
              {review.comment && <p className="mt-1">{review.comment}</p>}
              <p className="mt-1 text-xs">¡Gracias por tu calificación!</p>
            </div>
          ) : (
            <>
              <div role="radiogroup" aria-label="Calificación" className="flex justify-center gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} estrellas`}
                    onClick={() => setStars(n)}
                    className={`text-4xl leading-none transition ${n <= stars ? 'text-amber-500' : 'text-slate-300'}`}
                  >
                    ★
                  </button>
                ))}
              </div>
              <textarea
                value={comment} onChange={(e) => setComment(e.target.value)} maxLength={300} rows={3}
                placeholder="Cuéntanos tu experiencia (opcional)" className={field}
              />
              <button
                type="button" disabled={pending || stars === 0}
                onClick={() => run(submitReview, { rating: String(stars), comment })}
                className={primary}
              >
                Enviar calificación
              </button>
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button" disabled={pending} onClick={() => run(toggleFavorite)}
              className="rounded-2xl border border-slate-300 px-3 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              {isFavorite ? '★ En favoritos' : '☆ Guardar favorito'}
            </button>
            <Link href={repeatHref} className="rounded-2xl bg-blue-50 px-3 py-3 text-center text-sm font-semibold text-blue-800 hover:bg-blue-100">
              Repetir servicio
            </Link>
          </div>
        </section>
      )}

      <details className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-red-200">
        <summary className="cursor-pointer text-sm font-semibold text-red-700">
          Soporte urgente / Reportar incidente
        </summary>
        <div className="mt-3 space-y-3">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={field} aria-label="Tipo de incidente">
            <option value="no_llego">La asistente no llegó</option>
            <option value="conducta">Comportamiento inapropiado</option>
            <option value="seguridad">Problema de seguridad</option>
            <option value="dano_perdida">Daño o pérdida de un objeto</option>
            <option value="otro">Otro</option>
          </select>
          <textarea
            value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3}
            placeholder="Describe lo ocurrido (mínimo 10 caracteres)" className={field}
          />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} className="h-5 w-5 accent-red-600" />
            Es una emergencia
          </label>
          <button
            type="button" disabled={pending || description.trim().length < 10}
            onClick={() => run(reportIncident, { category, description, urgent: urgent ? 'on' : '' })}
            className="w-full rounded-2xl bg-red-600 px-4 py-3 text-base font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            Enviar reporte
          </button>
          <p className="text-xs text-slate-500">Si estás en peligro, llama de inmediato a la Policía Nacional al 105.</p>
        </div>
      </details>

      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`rounded-xl px-4 py-3 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
          {msg.text}
        </p>
      )}
    </div>
  )
}
