export type Role = 'client' | 'assistant' | 'admin'
export const HOME: Record<Role, string> = {
  client: '/cliente',
  assistant: '/asistente',
  admin: '/admin',
}
