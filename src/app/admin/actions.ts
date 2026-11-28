'use server'

import { revalidatePath } from 'next/cache'
import { requireSuperAdmin } from '@/lib/admin-auth'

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