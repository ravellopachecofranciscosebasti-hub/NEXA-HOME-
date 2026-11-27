import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Nexa Home',
    short_name: 'Nexa Home',
    description: 'Asistentes del hogar verificados en Lima',
    start_url: '/',
    display: 'standalone',
    background_color: '#f4f7fb',
    theme_color: '#1d4ed8',
    orientation: 'portrait',
    icons: [
      {
        src: '/favicon.ico',
        sizes: 'any',
        type: 'image/x-icon',
      },
    ],
  }
}