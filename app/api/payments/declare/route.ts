import { randomUUID } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getGuestBooking, getPaymentDetails } from '@/lib/payments/server'

const methodDetails = {
  mtn_money: (details: Awaited<ReturnType<typeof getPaymentDetails>>) => details.mobile_money.mtn,
  moov_money: (details: Awaited<ReturnType<typeof getPaymentDetails>>) => details.mobile_money.moov,
  celtiis_cash: (details: Awaited<ReturnType<typeof getPaymentDetails>>) => details.mobile_money.celtiis,
  bank_transfer: (details: Awaited<ReturnType<typeof getPaymentDetails>>) => details.bank_transfer,
}
const mimeExtensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

export async function POST(request: NextRequest) {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Le formulaire de paiement est invalide.' }, { status: 400 })
  }

  const reference = String(form.get('reference') ?? '')
  const token = String(form.get('access_token') ?? '')
  const method = String(form.get('method') ?? '') as keyof typeof methodDetails
  const transactionReference = String(form.get('transaction_reference') ?? '').trim().slice(0, 120)
  const evidence = form.get('evidence')
  if (!(method in methodDetails)) return NextResponse.json({ error: 'Choisissez un moyen de paiement accepté.' }, { status: 400 })
  if (transactionReference.length < 3) return NextResponse.json({ error: 'Indiquez la référence de votre transaction.' }, { status: 400 })
  if (evidence && !(evidence instanceof File)) return NextResponse.json({ error: 'Le justificatif est invalide.' }, { status: 400 })
  if (evidence instanceof File && (evidence.size < 1 || evidence.size > 5 * 1024 * 1024 || !(evidence.type in mimeExtensions))) {
    return NextResponse.json({ error: 'Le justificatif doit être une image JPG, PNG, WebP ou un PDF de 5 Mo maximum.' }, { status: 400 })
  }

  const booking = await getGuestBooking(reference, token)
  if (!booking) return NextResponse.json({ error: 'Référence ou code d’accès invalide.' }, { status: 404 })
  if (!booking.total_xof || booking.total_xof <= 0) return NextResponse.json({ error: 'Le montant du séjour doit être confirmé par l’hôtel avant tout paiement.' }, { status: 409 })

  const paymentDetails = await getPaymentDetails()
  const methodConfig = methodDetails[method](paymentDetails) as { enabled?: boolean }
  if (!methodConfig.enabled) return NextResponse.json({ error: 'Ce moyen de paiement n’est pas disponible actuellement.' }, { status: 409 })

  if (!['unpaid', 'refused'].includes(booking.payment_status)) {
    return NextResponse.json({ error: 'Cette demande a déjà un paiement en cours ou confirmé. Actualisez son suivi avant de continuer.' }, { status: 409 })
  }

  const admin = createAdminClient()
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
    method,
    amount_xof: booking.total_xof,
    transaction_reference: transactionReference,
    customer_transaction_reference: transactionReference,
    status: 'declared',
    declared_at: new Date().toISOString(),
    idempotency_key: randomUUID(),
  }).select('id').single()

  if (insertError || !payment) {
    await admin.from('booking_inquiries').update({ payment_status: previousPaymentStatus }).eq('id', booking.id).eq('payment_status', 'awaiting_verification')
    return NextResponse.json({ error: 'La déclaration n’a pas pu être enregistrée. Réessayez.' }, { status: 500 })
  }

  let evidencePath: string | null = null
  if (evidence instanceof File) {
    const extension = mimeExtensions[evidence.type]
    evidencePath = `${booking.id}/${payment.id}-${randomUUID()}.${extension}`
    const { error: uploadError } = await admin.storage.from('hotel-payment-evidence').upload(evidencePath, Buffer.from(await evidence.arrayBuffer()), {
      contentType: evidence.type,
      upsert: false,
    })
    if (uploadError) {
      await admin.from('payments').update({ status: 'failed', reviewed_at: new Date().toISOString() }).eq('id', payment.id)
      await admin.from('booking_inquiries').update({ payment_status: previousPaymentStatus }).eq('id', booking.id).eq('payment_status', 'awaiting_verification')
      return NextResponse.json({ error: 'Le justificatif n’a pas pu être sécurisé. Réessayez sans fichier ou choisissez un fichier plus petit.' }, { status: 500 })
    }
    await admin.from('payments').update({ evidence_path: evidencePath }).eq('id', payment.id)
  }

  await admin.from('audit_logs').insert({
    action: 'payment.declared',
    entity_type: 'payment',
    entity_id: payment.id,
    details: { booking_reference: booking.reference, method, amount_xof: booking.total_xof, evidence_attached: Boolean(evidencePath) },
  })

  return NextResponse.json({
    status: 'declared',
    message: 'Paiement déclaré. L’équipe de l’hôtel vérifiera la transaction avant de confirmer votre séjour.',
  }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}
