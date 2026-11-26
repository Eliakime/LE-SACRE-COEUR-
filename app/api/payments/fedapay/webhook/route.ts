import { Webhook } from 'fedapay'
import { NextResponse, type NextRequest } from 'next/server'
import { verifyAndRecordFedaPay } from '@/lib/payments/fedapay-server'

export async function POST(request: NextRequest) {
  const signature = request.headers.get('x-fedapay-signature')
  const secret = process.env.FEDAPAY_WEBHOOK_SECRET
  if (!signature || !secret) return NextResponse.json({ error: 'Webhook not configured.' }, { status: 503 })

  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (contentLength > 64 * 1024) return NextResponse.json({ error: 'Webhook payload too large.' }, { status: 413 })
  const rawBody = await request.text()
  let event: { entity?: string; object_id?: string | number }
  try {
    event = Webhook.constructEvent(rawBody, signature, secret) as { entity?: string; object_id?: string | number }
  } catch {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 })
  }

  if (event.entity !== 'transaction' || !event.object_id) return NextResponse.json({ received: true })

  try {
    await verifyAndRecordFedaPay(String(event.object_id))
    return NextResponse.json({ received: true })
  } catch {
    return NextResponse.json({ error: 'Could not verify transaction.' }, { status: 502 })
  }
}
