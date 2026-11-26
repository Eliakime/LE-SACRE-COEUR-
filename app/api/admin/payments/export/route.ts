import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { csvCell, requireFinanceStaff } from '@/lib/payments/server'

export async function GET() {
  const staff = await requireFinanceStaff()
  if ('error' in staff) return NextResponse.json({ error: 'Accès réservé à l’équipe comptable.' }, { status: staff.error === 'unauthorized' ? 401 : 403 })

  const admin = createAdminClient()
  const { data: payments, error } = await admin.from('payments')
    .select('id,reservation_id,booking_inquiry_id,method,amount_xof,transaction_reference,status,provider,created_at,paid_at,reviewed_at')
    .order('created_at', { ascending: false })
    .limit(5000)
  if (error) return NextResponse.json({ error: 'L’export est indisponible.' }, { status: 500 })

  const inquiryIds = [...new Set((payments ?? []).map((payment) => payment.booking_inquiry_id).filter(Boolean))]
  const reservationIds = [...new Set((payments ?? []).map((payment) => payment.reservation_id).filter(Boolean))]
  const [{ data: inquiries }, { data: reservations }] = await Promise.all([
    inquiryIds.length ? admin.from('booking_inquiries').select('id,reference,customer_name,customer_email').in('id', inquiryIds) : Promise.resolve({ data: [] }),
    reservationIds.length ? admin.from('reservations').select('id,booking_reference,customer_name,customer_email').in('id', reservationIds) : Promise.resolve({ data: [] }),
  ])
  const inquiryById = new Map((inquiries ?? []).map((item) => [item.id, item]))
  const reservationById = new Map((reservations ?? []).map((item) => [item.id, item]))

  const headers = ['Référence', 'Client', 'E-mail', 'Méthode', 'Montant XOF', 'Statut', 'Prestataire', 'Référence transaction', 'Créé le', 'Payé le', 'Vérifié le']
  const rows = (payments ?? []).map((payment) => {
    const guest = (payment.booking_inquiry_id && inquiryById.get(payment.booking_inquiry_id)) || (payment.reservation_id && reservationById.get(payment.reservation_id))
    return [guest?.reference ?? guest?.booking_reference ?? '', guest?.customer_name ?? '', guest?.customer_email ?? '', payment.method, payment.amount_xof, payment.status, payment.provider ?? '', payment.transaction_reference ?? '', payment.created_at, payment.paid_at ?? '', payment.reviewed_at ?? ''].map(csvCell).join(',')
  })
  const csv = `\uFEFF${[headers.map(csvCell).join(','), ...rows].join('\r\n')}`

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="sacre-coeur-paiements.csv"',
      'Cache-Control': 'no-store',
    },
  })
}
