import 'server-only' // falla el build si se importa desde el navegador
import { createClient } from '@supabase/supabase-js'

// service_role: ignora RLS. Úsalo solo en servidor (pagos, OTP, auditoría, promoción de roles).
export const supabaseAdmin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
