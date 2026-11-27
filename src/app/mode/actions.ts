'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type AppMode = 'client' | 'assistant'

export async function switchMode(targetMode: AppMode) {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims?.sub

  if (!userId) {
    redirect('/login')
  }

  const cookieStore = await cookies()

  cookieStore.set('nexa_mode', targetMode, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30 días
  })

  if (targetMode === 'assistant') {
    redirect('/asistente')
  }

  redirect('/')
}
