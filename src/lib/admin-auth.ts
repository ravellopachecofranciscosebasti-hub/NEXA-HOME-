import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/supabase/admin'

export async function getSuperAdmin() {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()

  const userId = auth?.claims?.sub as string | undefined
  const email = (auth?.claims?.email as string | undefined)?.toLowerCase()
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()

  if (!userId || !email || !adminEmail || email !== adminEmail) {
    return null
  }

  return { userId, email, admin: supabaseAdmin() }
}

export async function requireSuperAdmin() {
  const session = await getSuperAdmin()
  if (!session) {
    throw new Error('Acceso denegado: permisos de administrador requeridos.')
  }
  return session
}