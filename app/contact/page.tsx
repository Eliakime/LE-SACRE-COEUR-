import type { Metadata } from 'next'
import { PublicContactPage } from '@/components/payment-information'
import { getPaymentDetails } from '@/lib/payments/server'

export const metadata: Metadata = {
  title: 'Contact et coordonnées officielles',
  description: 'Contactez directement l’équipe de l’Hôtel Le Sacré-Cœur et consultez ses coordonnées officielles de paiement au Bénin.',
}

export default async function ContactPage() {
  const details = await getPaymentDetails()
  return <PublicContactPage details={details} />
}
