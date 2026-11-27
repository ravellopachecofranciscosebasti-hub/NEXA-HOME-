import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Nexa Home',
  description: 'Asistentes del hogar verificados en Lima',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Nexa Home',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#1d4ed8',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-dvh pb-20 antialiased">{children}</body>
    </html>
  )
}