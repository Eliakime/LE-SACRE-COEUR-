import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isSameOriginRequest, requireFinanceStaff } from '@/lib/payments/server'

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Origine de requête invalide.' }, { status: 403 })
  const staff = await requireFinanceStaff()
  if ('error' in staff) return NextResponse.json({ error: 'Accès réservé à l’équipe comptable.' }, { status: staff.error === 'unauthorized' ? 401 : 403 })

  let body: { payment_id?: string; action?: string; reason?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }
  if (!body.payment_id || !/^[0-9a-f-]{36}$/i.test(body.payment_id) || !['start_verification', 'confirm', 'refuse', 'refund', 'record_provider_refund'].includes(body.action ?? '')) {
    return NextResponse.json({ error: 'Action de paiement invalide.' }, { status: 400 })
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : ''
  if (['refund', 'record_provider_refund'].includes(body.action ?? '') && reason.length < 3) return NextResponse.json({ error: 'Ajoutez la référence ou la note de remboursement.' }, { status: 400 })

  const admin = createAdminClient()
  const { data: payment } = await admin.from('payments')
    .select('id,booking_inquiry_id,reservation_id,method,amount_xof,status,provider,gateway_transaction_id')
    .eq('id', body.payment_id)
    .maybeSingle()
  if (!payment) return NextResponse.json({ error: 'Paiement introuvable.' }, { status: 404 })

  let nextStatus: string
  let auditAction: string
  if (['confirm', 'refuse'].includes(body.action ?? '') && payment.provider) {
    return NextResponse.json({ error: 'Les paiements de passerelle sont confirmés ou refusés uniquement après vérification côté serveur.' }, { status: 409 })
  }
  if (body.action === 'start_verification') {
    if (payment.status !== 'declared' || payment.provider) return NextResponse.json({ error: 'Cette déclaration a déjà été prise en charge.' }, { status: 409 })
    nextStatus = 'awaiting_verification'
    auditAction = 'payment.review_started'
  } else if (body.action === 'confirm') {
    if (!['declared', 'awaiting_verification'].includes(payment.status)) return NextResponse.json({ error: 'Ce paiement n’est plus en attente de vérification.' }, { status: 409 })
    nextStatus = 'paid'
    auditAction = 'payment.confirmed'
  } else if (body.action === 'refuse') {
    if (!['declared', 'awaiting_verification'].includes(payment.status)) return NextResponse.json({ error: 'Ce paiement n’est plus en attente de vérification.' }, { status: 409 })
    nextStatus = 'refused'
    auditAction = 'payment.refused'
  } else {
    if (!['paid', 'confirmed'].includes(payment.status)) return NextResponse.json({ error: 'Seul un paiement confirmé peut être remboursé.' }, { status: 409 })
    if (body.action === 'record_provider_refund' && payment.provider !== 'fedapay') return NextResponse.json({ error: 'Cette opération concerne uniquement les paiements FedaPay.' }, { status: 409 })
    if (body.action === 'refund' && payment.provider === 'fedapay') return NextResponse.json({ error: 'Effectuez le remboursement dans FedaPay, puis consignez-le avec la référence du prestataire.' }, { status: 409 })
    nextStatus = 'refunded'
    auditAction = body.action === 'record_provider_refund' ? 'payment.provider_refund_recorded' : 'payment.refunded'
  }

  const now = new Date().toISOString()
  const update: Record<string, unknown> = { status: nextStatus, reviewed_at: now, verified_by: staff.user.id }
  if (body.action === 'confirm') update.paid_at = now
  const { data: changed, error } = await admin.from('payments').update(update)
    .eq('id', payment.id)
    .eq('status', payment.status)
    .select('id')
    .maybeSingle()
  if (error) return NextResponse.json({ error: 'Le statut du paiement n’a pas pu être modifié.' }, { status: 500 })
  if (!changed) return NextResponse.json({ error: 'Un autre membre de l’équipe a déjà modifié ce paiement. Actualisez la page.' }, { status: 409 })

  if (payment.booking_inquiry_id && body.action !== 'start_verification') {
    const bookingPaymentStatus = body.action === 'confirm' ? 'confirmed' : ['refund', 'record_provider_refund'].includes(body.action ?? '') ? 'refunded' : 'refused'
    await admin.from('booking_inquiries').update({ payment_status: bookingPaymentStatus }).eq('id', payment.booking_inquiry_id)
  }
  await admin.from('audit_logs').insert({
    actor_id: staff.user.id,
    action: auditAction,
    entity_type: 'payment',
    entity_id: payment.id,
    details: { amount_xof: payment.amount_xof, previous_status: payment.status, next_status: nextStatus, reason: reason || null },
  })

  return NextResponse.json({ status: nextStatus })
}
