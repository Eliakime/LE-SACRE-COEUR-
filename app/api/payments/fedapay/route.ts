import { randomUUID } from 'node:crypto'
import { FedaPay, Transaction } from 'fedapay'
import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { fedapayIsConfigured, getGuestBooking, getPaymentDetails } from '@/lib/payments/server'

export async function POST(request: NextRequest) {
  if (!fedapayIsConfigured()) {
    return NextResponse.json({ error: 'Le paiement par carte n’est pas encore configuré.' }, { status: 503 })
  }

  let body: { reference?: string; access_token?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }

  const reference = body.reference ?? ''
  const token = body.access_token ?? ''
  const booking = await getGuestBooking(reference, token)
  if (!booking || !booking.total_xof) return NextResponse.json({ error: 'Référence ou code d’accès invalide.' }, { status: 404 })

  const settings = await getPaymentDetails()
  if (!settings.card.fedapay_enabled) return NextResponse.json({ error: 'Le paiement par carte n’est pas disponible actuellement.' }, { status: 409 })

  const idempotencyKey = request.headers.get('Idempotency-Key')
  if (!idempotencyKey || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) return NextResponse.json({ error: 'Clé de paiement invalide. Réessayez.' }, { status: 400 })
  if (!['unpaid', 'refused'].includes(booking.payment_status)) return NextResponse.json({ error: 'Cette demande a déjà un paiement en cours ou confirmé. Actualisez son suivi avant de continuer.' }, { status: 409 })

  const admin = createAdminClient()
  const { data: existing } = await admin.from('payments').select('id').eq('idempotency_key', idempotencyKey).maybeSingle()
  if (existing) return NextResponse.json({ error: 'Cette tentative de paiement existe déjà. Actualisez le suivi avant de réessayer.' }, { status: 409 })

  const previousPaymentStatus = booking.payment_status
  const { data: claim, error: claimError } = await admin.from('booking_inquiries')
    .update({ payment_status: 'awaiting_verification' })
    .eq('id', booking.id)
    .eq('payment_status', previousPaymentStatus)
    .select('id')
    .maybeSingle()
  if (claimError || !claim) return NextResponse.json({ error: 'Un paiement est déjà en cours. Actualisez le suivi de votre demande.' }, { status: 409 })

  const { data: payment, error: insertError } = await admin.from('payments').insert({
    booking_inquiry_id: booking.id,
    method: 'fedapay',
    provider: 'fedapay',
    amount_xof: booking.total_xof,
    status: 'awaiting_verification',
    declared_at: new Date().toISOString(),
    idempotency_key: idempotencyKey,
  }).select('id').single()
  if (insertError || !payment) {
    await admin.from('booking_inquiries').update({ payment_status: previousPaymentStatus }).eq('id', booking.id).eq('payment_status', 'awaiting_verification')
    return NextResponse.json({ error: 'La tentative de paiement n’a pas pu être créée.' }, { status: 500 })
  }

  try {
    FedaPay.setApiKey(process.env.FEDAPAY_SECRET_KEY!)
    FedaPay.setEnvironment(process.env.FEDAPAY_ENVIRONMENT === 'live' ? 'live' : 'sandbox')

    const transaction = await Transaction.create({
      description: `Séjour Hôtel Le Sacré-Cœur · ${booking.reference}`,
      amount: booking.total_xof,
      currency: { iso: 'XOF' },
      customer: {
        firstname: booking.customer_name.split(/\s+/)[0],
        lastname: booking.customer_name.split(/\s+/).slice(1).join(' ') || booking.customer_name,
        email: booking.customer_email,
        phone_number: { number: booking.customer_phone.replace(/\D/g, ''), country: 'bj' },
      },
    })

    const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : request.nextUrl.origin)
    const returnUrl = new URL('/api/payments/fedapay/return', configuredOrigin)
    returnUrl.searchParams.set('reference', booking.reference)
    returnUrl.searchParams.set('transaction', String(transaction.id))
    const tokenResult = await transaction.generateToken({ return_url: returnUrl.toString() }) as unknown as { url?: string }
    if (!tokenResult.url || !transaction.id) throw new Error('FedaPay did not return a checkout URL.')

    const { error: updateError } = await admin.from('payments').update({
      gateway_transaction_id: String(transaction.id),
      transaction_reference: typeof transaction.reference === 'string' ? transaction.reference : null,
    }).eq('id', payment.id)
    if (updateError) throw new Error('Could not save FedaPay transaction reference.')

    const response = NextResponse.json({ checkout_url: tokenResult.url }, { headers: { 'Cache-Control': 'no-store' } })
    response.cookies.set('sacre_booking_access', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24,
    })
    return response
  } catch {
    await admin.from('payments').update({ status: 'failed', reviewed_at: new Date().toISOString() }).eq('id', payment.id)
    await admin.from('booking_inquiries').update({ payment_status: previousPaymentStatus }).eq('id', booking.id).eq('payment_status', 'awaiting_verification')
    return NextResponse.json({ error: 'La plateforme de paiement ne répond pas. Aucun paiement n’a été confirmé; réessayez ou contactez l’hôtel.' }, { status: 502 })
  }
}
