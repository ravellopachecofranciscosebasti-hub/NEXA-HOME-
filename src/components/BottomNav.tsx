'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { switchMode, type AppMode } from '@/app/mode/actions'

type Props = {
  isLoggedIn: boolean
  activeMode: AppMode
  isActiveAssistant: boolean
}

export default function BottomNav({ isLoggedIn, activeMode, isActiveAssistant }: Props) {
  const pathname = usePathname()

  // No mostrar barra inferior en login
  if (pathname === '/login') return null

  const isWorker = isLoggedIn && activeMode === 'assistant'

  const clientTabs = [
    { href: '/', label: 'Explorar', icon: '🔍', match: pathname === '/' || pathname.startsWith('/asistentes') || pathname.startsWith('/reservar') },
    { href: '/mis-reservas', label: 'Reservas', icon: '📅', match: pathname.startsWith('/mis-reservas') || pathname.startsWith('/reserva/') },
  ]

  const workerTabs = [
    { href: '/asistente', label: 'Agenda', icon: '📋', match: pathname === '/asistente' },
  ]

  return (
    <nav
      aria-label="Navegación principal"
      className={`fixed bottom-0 left-0 right-0 z-20 border-t backdrop-blur-md transition-colors ${
        isWorker
          ? 'border-slate-800 bg-slate-950/95 text-slate-300'
          : 'border-slate-200 bg-white/95 text-slate-600'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-md items-center justify-around px-2">
        {(isWorker ? workerTabs : clientTabs).map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-xs font-semibold transition ${
              tab.match
                ? isWorker
                  ? 'text-emerald-400'
                  : 'text-blue-700'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            <span className="text-lg leading-none" aria-hidden>{tab.icon}</span>
            <span>{tab.label}</span>
          </Link>
        ))}

        {isLoggedIn ? (
          <form action={switchMode.bind(null, isWorker ? 'client' : 'assistant')} className="flex-1">
            <button
              type="submit"
              className="flex w-full flex-col items-center justify-center gap-0.5 py-1 text-xs font-semibold transition"
            >
              <span className="text-lg leading-none" aria-hidden>
                {isWorker ? '🏠' : '💼'}
              </span>
              <span className={isWorker ? 'text-white' : isActiveAssistant ? 'text-emerald-700' : 'text-slate-700'}>
                {isWorker ? 'Modo Cliente' : isActiveAssistant ? 'Modo Trabajo' : 'Trabajar'}
              </span>
            </button>
          </form>
        ) : (
          <Link
            href="/login"
            className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-xs font-semibold text-blue-700"
          >
            <span className="text-lg leading-none" aria-hidden>👤</span>
            <span>Ingresar</span>
          </Link>
        )}
      </div>
    </nav>
  )
}