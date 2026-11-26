import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getGuestBooking } from '@/lib/payments/server'

async function statusResponse(reference: string, token: string) {
  const booking = await getGuestBooking(reference, token)
  if (!booking) return NextResponse.json({ error: 'Référence ou code d’accès invalide.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } })

  const admin = createAdminClient()
  const { data: payments } = await admin.from('payments')
    .select('id,method,amount_xof,status,transaction_reference,created_at,reviewed_at')
    .eq('booking_inquiry_id', booking.id)
    .order('created_at', { ascending: false })
    .limit(5)

  return NextResponse.json({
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
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  let input: { reference?: string; token?: string }
  try {
    input = await request.json()
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
  }
  return statusResponse(input.reference ?? '', input.token ?? '')
}

export async function GET(request: Request) {
  const reference = new URL(request.url).searchParams.get('reference') ?? ''
  const token = (await cookies()).get('sacre_booking_access')?.value ?? ''
  return statusResponse(reference, token)
}
