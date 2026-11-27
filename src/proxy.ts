import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { HOME, type Role } from '@/lib/roles'

function buildCsp(nonce: string) {
  const dev = process.env.NODE_ENV !== 'production'
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co", // añadir la pasarela de pago luego
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ')
}

export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID())
  const csp = buildCsp(nonce)
  const reqHeaders = new Headers(request.headers)
  reqHeaders.set('x-nonce', nonce)
  reqHeaders.set('content-security-policy', csp)

  let response = NextResponse.next({ request: { headers: reqHeaders } })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request: { headers: reqHeaders } })
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    },
  )

  // Valida el JWT y refresca la sesión si hace falta (requiere supabase-js reciente)
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims as Record<string, unknown> | undefined
  const role = claims?.user_role as Role | undefined
const path = request.nextUrl.pathname
  const activeMode = request.cookies.get('nexa_mode')?.value ?? 'client'

  const redirectTo = (to: string) => {
    const url = request.nextUrl.clone()
    url.pathname = to
    url.search = ''
    const res = NextResponse.redirect(url)
    response.cookies.getAll().forEach((c) => res.cookies.set(c))
    res.headers.set('content-security-policy', csp)
    return res
  }

  // 1. Aislamiento de contextos (Estilo inDrive: Cliente vs Trabajador)
  if (claims?.sub && role !== 'admin') {
    const clientPaths = ['/', '/asistentes', '/reservar']
    const isClientRoute = clientPaths.includes(path) || path.startsWith('/reserva')
    const isAssistantRoute = path === '/asistente' || path.startsWith('/asistente/')

    // Si está en MODO ASISTENTE y quiere ver pantallas de cliente -> mandar a /asistente
    if (activeMode === 'assistant' && isClientRoute) {
      return redirectTo('/asistente')
    }

    // Si está en MODO CLIENTE y entra directo a /asistente sin usar el botón de cambio -> mandar a /
    if (activeMode === 'client' && isAssistantRoute) {
      return redirectTo('/')
    }
  }

  // 2. Protección de áreas por rol (manteniendo tu regla de admin y login)
  const area = (Object.keys(HOME) as Role[]).find(
    (r) => path === HOME[r] || path.startsWith(`${HOME[r]}/`),
  )
  if (area) {
    if (!claims?.sub) return redirectTo('/login')
    if (area !== 'assistant' && role && role !== area) return redirectTo(HOME[role])
    if (area === 'admin' && claims?.aal !== 'aal2' && path !== '/admin/mfa') {
      return redirectTo('/admin/mfa')
    }
  }

  response.headers.set('content-security-policy', csp)
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)'],
}
