import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { AdminPaymentsDashboard } from '@/components/admin-payments'
import { requireFinanceStaff, getPaymentDetails, fedapayIsConfigured } from '@/lib/payments/server'
import { createAdminClient } from '@/lib/supabase/admin'

export default async function AdminPaymentsPage() {
  const staff = await requireFinanceStaff()
  if ('error' in staff && staff.error === 'unauthorized') redirect('/admin/login')
  if ('error' in staff) return <main className="admin-denied"><div className="admin-denied-card"><ShieldCheck aria-hidden="true" /><p className="eyebrow">ACCÈS RESTREINT</p><h1>Cette page est réservée à l’équipe financière.</h1><p>Contactez un administrateur si vous avez besoin d’un accès.</p><Link className="primary-button" href="/admin">Retour au tableau de bord</Link></div></main>

  const admin = createAdminClient()
  const { data: payments } = await admin.from('payments')
    .select('id,reservation_id,booking_inquiry_id,method,amount_xof,transaction_reference,customer_transaction_reference,status,provider,gateway_transaction_id,evidence_path,created_at,declared_at,reviewed_at,paid_at')
    .order('created_at', { ascending: false })
    .limit(250)

  const bookingIds = [...new Set((payments ?? []).map((payment) => payment.booking_inquiry_id).filter(Boolean))]
  const reservationIds = [...new Set((payments ?? []).map((payment) => payment.reservation_id).filter(Boolean))]
  const [{ data: inquiries }, { data: reservations }, paymentDetails] = await Promise.all([
    bookingIds.length ? admin.from('booking_inquiries').select('id,reference,customer_name,customer_email,customer_phone,check_in,check_out').in('id', bookingIds) : Promise.resolve({ data: [] }),
    reservationIds.length ? admin.from('reservations').select('id,booking_reference,customer_name,customer_email,customer_phone,check_in,check_out').in('id', reservationIds) : Promise.resolve({ data: [] }),
    getPaymentDetails(),
  ])
  const inquiryById = new Map((inquiries ?? []).map((item) => [item.id, item]))
  const reservationById = new Map((reservations ?? []).map((item) => [item.id, item]))

  const paymentRows = await Promise.all((payments ?? []).map(async (payment) => {
    const guest = (payment.booking_inquiry_id && inquiryById.get(payment.booking_inquiry_id)) || (payment.reservation_id && reservationById.get(payment.reservation_id)) || null
    const evidence = payment.evidence_path
      ? await admin.storage.from('hotel-payment-evidence').createSignedUrl(payment.evidence_path, 300)
      : null
    return { ...payment, guest, evidence_url: evidence?.data?.signedUrl ?? null }
  }))

  const { data: profile } = await admin.from('profiles').select('full_name').eq('id', staff.user.id).maybeSingle()
  return <AdminPaymentsDashboard initialPayments={paymentRows} initialSettings={paymentDetails} fedapayConfigured={fedapayIsConfigured()} staffName={profile?.full_name || staff.user.email || 'Équipe financière'} />
}
