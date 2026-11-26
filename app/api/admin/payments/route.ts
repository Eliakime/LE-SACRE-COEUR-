import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { DEFAULT_PAYMENT_DETAILS, fedapayIsConfigured, isSameOriginRequest, requireFinanceStaff } from '@/lib/payments/server'

export async function GET() {
  const staff = await requireFinanceStaff()
  if ('error' in staff) return NextResponse.json({ error: 'Accès réservé à l’équipe comptable.' }, { status: staff.error === 'unauthorized' ? 401 : 403 })

  const admin = createAdminClient()
  const [{ data: payments, error }, { data: setting }] = await Promise.all([
    admin.from('payments').select('id,reservation_id,booking_inquiry_id,method,amount_xof,transaction_reference,customer_transaction_reference,status,provider,gateway_transaction_id,evidence_path,created_at,declared_at,reviewed_at,paid_at').order('created_at', { ascending: false }).limit(250),
    admin.from('site_settings').select('value,is_public').eq('key', 'official_payment_details').maybeSingle(),
  ])
  if (error) return NextResponse.json({ error: 'Les paiements ne sont pas disponibles.' }, { status: 500 })

  const bookingIds = [...new Set((payments ?? []).map((payment) => payment.booking_inquiry_id).filter(Boolean))]
  const reservationIds = [...new Set((payments ?? []).map((payment) => payment.reservation_id).filter(Boolean))]
  const [{ data: inquiries }, { data: reservations }] = await Promise.all([
    bookingIds.length ? admin.from('booking_inquiries').select('id,reference,customer_name,customer_email,customer_phone,check_in,check_out').in('id', bookingIds) : Promise.resolve({ data: [] }),
    reservationIds.length ? admin.from('reservations').select('id,booking_reference,customer_name,customer_email,customer_phone,check_in,check_out').in('id', reservationIds) : Promise.resolve({ data: [] }),
  ])

  const inquiryById = new Map((inquiries ?? []).map((booking) => [booking.id, booking]))
  const reservationById = new Map((reservations ?? []).map((booking) => [booking.id, booking]))
  const paymentDetails = setting?.is_public && setting.value && typeof setting.value === 'object'
    ? { ...DEFAULT_PAYMENT_DETAILS, ...(setting.value as Record<string, unknown>) }
    : DEFAULT_PAYMENT_DETAILS

  return NextResponse.json({
    payments: (payments ?? []).map((payment) => ({
      ...payment,
      guest: (payment.booking_inquiry_id && inquiryById.get(payment.booking_inquiry_id)) || (payment.reservation_id && reservationById.get(payment.reservation_id)) || null,
    })),
    settings: paymentDetails,
    fedapay_configured: fedapayIsConfigured(),
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Origine de requête invalide.' }, { status: 403 })
  const staff = await requireFinanceStaff()
  if ('error' in staff) return NextResponse.json({ error: 'Accès réservé à l’équipe comptable.' }, { status: staff.error === 'unauthorized' ? 401 : 403 })

  let input: Record<string, unknown>
  try {
    input = await request.json()
  } catch {
    return NextResponse.json({ error: 'Paramètres invalides.' }, { status: 400 })
  }

  const readText = (object: unknown, key: string, max: number) => {
    if (!object || typeof object !== 'object') return null
    const value = (object as Record<string, unknown>)[key]
    return typeof value === 'string' && value.trim().length <= max ? value.trim() : null
  }
  const enabled = (object: unknown, key: string) => Boolean(object && typeof object === 'object' && (object as Record<string, unknown>)[key] === true)
  const mobile = input.mobile_money as Record<string, unknown> | undefined
  const bank = input.bank_transfer as Record<string, unknown> | undefined
  const contact = input.contact as Record<string, unknown> | undefined
  const card = input.card as Record<string, unknown> | undefined
  const mtnNumber = readText(mobile?.mtn, 'number', 40)
  const moovNumber = readText(mobile?.moov, 'number', 40)
  const celtiisNumber = readText(mobile?.celtiis, 'number', 40)
  const bankName = readText(bank, 'bank', 80)
  const accountNumber = readText(bank, 'account_number', 64)
  const whatsapp = readText(contact, 'whatsapp', 40)
  const email = readText(contact, 'email', 254)

  const validPhone = (value: string | null) => Boolean(value && /^[+()0-9.\s-]{6,40}$/.test(value))
  if (!mtnNumber || !moovNumber || (enabled(mobile?.celtiis, 'enabled') && !celtiisNumber) || !validPhone(mtnNumber) || !validPhone(moovNumber) || (celtiisNumber && !validPhone(celtiisNumber)) || !validPhone(whatsapp) || !bankName || !accountNumber || !/^[A-Za-z0-9\s-]{4,64}$/.test(accountNumber) || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Vérifiez les coordonnées avant de les enregistrer.' }, { status: 400 })
  }
  if (enabled(card, 'fedapay_enabled') && !fedapayIsConfigured()) {
    return NextResponse.json({ error: 'Ajoutez d’abord les identifiants FedaPay côté serveur pour activer le paiement par carte.' }, { status: 409 })
  }
  if (enabled(card, 'kkiapay_enabled')) {
    return NextResponse.json({ error: 'Kkiapay n’est pas encore configuré. Laissez cette option désactivée.' }, { status: 409 })
  }

  const value = {
    mobile_money: {
      mtn: { ...DEFAULT_PAYMENT_DETAILS.mobile_money.mtn, number: mtnNumber, enabled: enabled(mobile?.mtn, 'enabled') },
      moov: { ...DEFAULT_PAYMENT_DETAILS.mobile_money.moov, number: moovNumber, enabled: enabled(mobile?.moov, 'enabled') },
      celtiis: { ...DEFAULT_PAYMENT_DETAILS.mobile_money.celtiis, number: celtiisNumber || null, enabled: enabled(mobile?.celtiis, 'enabled') },
    },
    bank_transfer: { bank: bankName, account_number: accountNumber, enabled: enabled(bank, 'enabled') },
    contact: { whatsapp, email },
    card: { fedapay_enabled: enabled(card, 'fedapay_enabled'), kkiapay_enabled: false },
  }

  const admin = createAdminClient()
  const { error } = await admin.from('site_settings').upsert({ key: 'official_payment_details', value, is_public: true }, { onConflict: 'key' })
  if (error) return NextResponse.json({ error: 'Les coordonnées n’ont pas pu être enregistrées.' }, { status: 500 })

  await admin.from('audit_logs').insert({
    actor_id: staff.user.id,
    action: 'payment.settings_updated',
    entity_type: 'site_settings',
    details: { setting: 'official_payment_details' },
  })

  return NextResponse.json({ settings: value })
}
