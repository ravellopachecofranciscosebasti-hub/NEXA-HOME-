'use server'

import { revalidatePath } from 'next/cache'
import { requireSuperAdmin } from '@/lib/admin-auth'

const VERIFICATION_TYPES = [
  'dni',
  'antecedentes_policiales',
  'antecedentes_penales',
  'referencias',
] as const

export async function setAssistantStatus(formData: FormData) {
  const { userId, admin } = await requireSuperAdmin()

  const assistantId = String(formData.get('assistantId') ?? '')
  const newStatus = String(formData.get('status') ?? '') as 'active' | 'suspended' | 'pending'
  const reason = String(formData.get('reason') ?? '').trim()

  if (!assistantId || !['active', 'suspended', 'pending'].includes(newStatus)) {
    return
  }

  const { error } = await admin
    .from('assistants')
    .update({ status: newStatus })
    .eq('id', assistantId)

  if (error) {
    console.error('Error actualizando asistente:', error)
    return
  }

  // Si se aprueba, asegurar verificaciones, servicios y distritos base
  if (newStatus === 'active') {
    const now = new Date().toISOString()

    // 1. Verificar credenciales requeridas por assistant_cards
    const { data: existingVerifs } = await admin
      .from('assistant_verifications')
      .select('type')
      .eq('assistant_id', assistantId)

    const existingTypes = new Set((existingVerifs ?? []).map((v) => v.type))
    const missingVerifs = VERIFICATION_TYPES.filter((t) => !existingTypes.has(t)).map((type) => ({
      assistant_id: assistantId,
      type,
      status: 'verified',
      verified_at: now,
    }))

    if (missingVerifs.length > 0) {
      await admin.from('assistant_verifications').insert(missingVerifs)
    }

    // 2. Asignar servicios activos si aún no tiene
    const { count: serviceCount } = await admin
      .from('assistant_services')
      .select('*', { count: 'exact', head: true })
      .eq('assistant_id', assistantId)

    if (!serviceCount) {
      const { data: services } = await admin.from('services').select('id').eq('is_active', true)
      if (services?.length) {
        await admin.from('assistant_services').insert(
          services.map((s) => ({
            assistant_id: assistantId,
            service_id: s.id,
            hourly_rate: 20,
          }))
        )
      }
    }

    // 3. Asignar distritos activos si aún no tiene
    const { count: districtCount } = await admin
      .from('assistant_districts')
      .select('*', { count: 'exact', head: true })
      .eq('assistant_id', assistantId)

    if (!districtCount) {
      const { data: districts } = await admin.from('districts').select('id').eq('is_active', true)
      if (districts?.length) {
        await admin.from('assistant_districts').insert(
          districts.map((d) => ({
            assistant_id: assistantId,
            district_id: d.id,
          }))
        )
      }
    }
  }

  await admin.from('audit_logs').insert({
    actor_id: userId,
    action: `admin.assistant_${newStatus}`,
    entity: 'assistant',
    entity_id: assistantId,
    meta: reason ? { reason } : {},
  })

  revalidatePath('/admin')
  revalidatePath('/asistente')
  revalidatePath('/asistentes')
}