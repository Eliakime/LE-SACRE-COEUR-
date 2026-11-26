import { NextResponse, type NextRequest } from 'next/server'
import { verifyAndRecordFedaPay } from '@/lib/payments/fedapay-server'

export async function GET(request: NextRequest) {
  const transactionId = request.nextUrl.searchParams.get('transaction') ?? ''
  const verification = await verifyAndRecordFedaPay(transactionId).catch(() => 'pending' as const)
  const landing = new URL('/payment', request.url)
  landing.searchParams.set('payment', verification === 'paid' ? 'received' : verification === 'failed' ? 'failed' : 'processing')
  const reference = request.nextUrl.searchParams.get('reference')
  if (reference) landing.searchParams.set('reference', reference)
  return NextResponse.redirect(landing, 303)
}
