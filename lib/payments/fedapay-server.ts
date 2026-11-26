import 'server-only'

import { FedaPay, Transaction } from 'fedapay'
import { createAdminClient } from '@/lib/supabase/admin'
import { fedapayIsConfigured } from '@/lib/payments/server'

export type FedaPayVerification = 'paid' | 'failed' | 'pending'

export async function verifyAndRecordFedaPay(transactionId: string): Promise<FedaPayVerification> {
  if (!fedapayIsConfigured() || !/^\d+$/.test(transactionId)) return 'pending'

  FedaPay.setApiKey(process.env.FEDAPAY_SECRET_KEY!)
  FedaPay.setEnvironment(process.env.FEDAPAY_ENVIRONMENT === 'live' ? 'live' : 'sandbox')

  const admin = createAdminClient()
  const { data: payment } = await admin.from('payments')
    .select('id,booking_inquiry_id,amount_xof,status')
    .eq('provider', 'fedapay')
    .eq('gateway_transaction_id', transactionId)
    .maybeSingle()
  if (!payment) return 'pending'
  if (payment.status === 'paid') return 'paid'
  if (payment.status === 'failed') return 'failed'
  if (!['declared', 'awaiting_verification'].includes(payment.status)) return 'pending'

  const transaction = await Transaction.retrieve(transactionId) as unknown as {
    id: number | string
    amount: number | string
    status: string
    currency?: { iso?: string }
  }
  const transactionStatus = transaction.status.toLowerCase()
  const matchesPayment = String(transaction.id) === transactionId
    && Number(transaction.amount) === payment.amount_xof
    && transaction.currency?.iso?.toUpperCase() === 'XOF'
  if (!matchesPayment) return 'pending'

  const now = new Date().toISOString()
  if (['approved', 'transferred'].includes(transactionStatus)) {
    const { data: changed, error } = await admin.from('payments').update({ status: 'paid', paid_at: now, reviewed_at: now })
      .eq('id', payment.id)
      .in('status', ['declared', 'awaiting_verification'])
      .select('id')
      .maybeSingle()
    if (error) return 'pending'
    if (!changed) return 'pending'

    if (payment.booking_inquiry_id) {
      await admin.from('booking_inquiries').update({ payment_status: 'confirmed' }).eq('id', payment.booking_inquiry_id)
    }
    await admin.from('audit_logs').insert({
      action: 'payment.gateway_verified',
      entity_type: 'payment',
      entity_id: payment.id,
      details: { provider: 'fedapay', transaction_id: transactionId, amount_xof: payment.amount_xof },
    })
    return 'paid'
  }

  if (['declined', 'canceled', 'cancelled', 'expired', 'refused'].includes(transactionStatus)) {
    const { data: changed, error } = await admin.from('payments').update({ status: 'failed', reviewed_at: now })
      .eq('id', payment.id)
      .in('status', ['declared', 'awaiting_verification'])
      .select('id')
      .maybeSingle()
    if (error) return 'pending'
    if (!changed) return 'pending'

    if (payment.booking_inquiry_id) {
      await admin.from('booking_inquiries').update({ payment_status: 'unpaid' }).eq('id', payment.booking_inquiry_id)
    }
    await admin.from('audit_logs').insert({
      action: 'payment.gateway_failed',
      entity_type: 'payment',
      entity_id: payment.id,
      details: { provider: 'fedapay', transaction_id: transactionId, gateway_status: transactionStatus },
    })
    return 'failed'
  }

  return 'pending'
}
