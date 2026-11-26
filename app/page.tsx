import { HotelSite } from '@/components/hotel-site'
import { fedapayIsConfigured, getPaymentDetails } from '@/lib/payments/server'

const hotelStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'Hotel',
  name: 'Hôtel Le Sacré-Cœur',
  slogan: 'Servir avec joie',
  description: 'Une hospitalité sincère au Bénin. Contactez l’équipe pour connaître les disponibilités et confirmer votre séjour.',
  currenciesAccepted: 'XOF',
}

export default async function HomePage() {
  const [paymentDetails, fedapayAvailable] = await Promise.all([getPaymentDetails(), Promise.resolve(fedapayIsConfigured())])
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(hotelStructuredData).replace(/</g, '\\u003c') }} />
      <HotelSite paymentDetails={paymentDetails} fedapayAvailable={fedapayAvailable} />
    </>
  )
}
