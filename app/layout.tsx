import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'Hôtel Le Sacré-Cœur | Servir avec joie',
    template: '%s | Hôtel Le Sacré-Cœur',
  },
  description: 'Découvrez l’Hôtel Le Sacré-Cœur au Bénin, demandez votre séjour, consultez les coordonnées officielles de paiement et suivez votre demande en toute sécurité.',
  applicationName: 'Hôtel Le Sacré-Cœur',
  openGraph: {
    title: 'Hôtel Le Sacré-Cœur — Servir avec joie',
    description: 'Une hospitalité sincère au Bénin.',
    type: 'website',
    locale: 'fr_BJ',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#f9f8f5',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body className="antialiased">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
