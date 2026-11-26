import { cookies } from 'next/headers'
import type { Metadata } from 'next'
import { PaymentLookupPage, type PaymentLookupResult } from '@/components/payment-information'
import { getGuestBooking, getPaymentDetails } from '@/lib/payments/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const metadata: Metadata = {
  title: 'Suivre ma demande et un paiement',
  description: 'Consultez en privé le statut de votre demande de séjour et de votre paiement avec votre référence et votre code d’accès.',
  robots: { index: false, follow: false },
}

type SearchParams = Promise<{ reference?: string | string[]; payment?: string | string[] }>

export default async function PaymentPage({ searchParams }: { searchParams: SearchParams }) {
  const [details, query, cookieStore] = await Promise.all([getPaymentDetails(), searchParams, cookies()])
  const reference = typeof query.reference === 'string' ? query.reference : ''
  const outcome = typeof query.payment === 'string' ? query.payment : undefined
  const accessToken = cookieStore.get('sacre_booking_access')?.value ?? ''
  let initialResult: PaymentLookupResult | null = null

  if (reference && accessToken) {
    const booking = await getGuestBooking(reference, accessToken)
    if (booking) {
      const admin = createAdminClient()
      const { data: payments } = await admin.from('payments')
        .select('method,amount_xof,status,transaction_reference,created_at,reviewed_at')
        .eq('booking_inquiry_id', booking.id)
        .order('created_at', { ascending: false })
        .limit(5)
      initialResult = {
        reference: booking.reference,
        total_xof: booking.total_xof,
        payment_status: booking.payment_status,
        payments: (payments ?? []).map((payment) => ({
          method: payment.method,
          amount_xof: payment.amount_xof,
          status: payment.status,
          transaction_reference: payment.transaction_reference,
          created_at: payment.created_at,
          reviewed_at: payment.reviewed_at,
        })),
      }
    }
  }

  return <PaymentLookupPage details={details} initialReference={reference} initialResult={initialResult} paymentOutcome={outcome} />
}
