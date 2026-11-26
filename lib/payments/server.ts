import 'server-only'

import { createHash, timingSafeEqual } from 'node:crypto'
import { createClient as createSessionClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const DEFAULT_PAYMENT_DETAILS = {
  mobile_money: {
    mtn: { label: 'MTN Mobile Money', number: '01 61 23 65 63', enabled: true },
    moov: { label: 'Moov Money', number: '01 45 38 87 77', enabled: true },
    celtiis: { label: 'Celtiis Cash', number: null as string | null, enabled: false },
  },
  bank_transfer: { bank: 'ECOBANK', account_number: '110336611002', enabled: true },
  contact: { whatsapp: '01 59 70 78 68', email: 'centreaccueilsacrecoeur3909@gmail.com' },
  card: { fedapay_enabled: false, kkiapay_enabled: false },
}

export type PaymentDetails = typeof DEFAULT_PAYMENT_DETAILS

const allowedRoles = ['super_admin', 'admin', 'accountant']

export function hashGuestToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export function secureTokenMatches(supplied: string, storedHash: string) {
  const suppliedHash = Buffer.from(hashGuestToken(supplied), 'hex')
  const expectedHash = Buffer.from(storedHash, 'hex')
  return suppliedHash.length === expectedHash.length && timingSafeEqual(suppliedHash, expectedHash)
}

export async function getGuestBooking(reference: string, token: string) {
  if (!/^SC-[A-Z0-9]{8,16}$/i.test(reference) || token.length < 32 || token.length > 256) return null
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('booking_inquiries')
    .select('id,reference,total_xof,payment_status,guest_token_hash,customer_name,customer_email,customer_phone,room_category,check_in,check_out,requested_rooms')
    .eq('reference', reference.toUpperCase())
    .maybeSingle()

  if (error || !data || !data.guest_token_hash || !secureTokenMatches(token, data.guest_token_hash)) return null
  return data
}

export async function getPaymentDetails(): Promise<PaymentDetails> {
  const admin = createAdminClient()
  const { data } = await admin.from('site_settings').select('value,is_public').eq('key', 'official_payment_details').maybeSingle()
  if (!data?.is_public || !data.value || typeof data.value !== 'object') return DEFAULT_PAYMENT_DETAILS

  const value = data.value as Partial<PaymentDetails>
  return {
    mobile_money: { ...DEFAULT_PAYMENT_DETAILS.mobile_money, ...(value.mobile_money ?? {}) },
    bank_transfer: { ...DEFAULT_PAYMENT_DETAILS.bank_transfer, ...(value.bank_transfer ?? {}) },
    contact: { ...DEFAULT_PAYMENT_DETAILS.contact, ...(value.contact ?? {}) },
    card: { ...DEFAULT_PAYMENT_DETAILS.card, ...(value.card ?? {}) },
  }
}

export function fedapayIsConfigured() {
  return Boolean(process.env.FEDAPAY_SECRET_KEY && process.env.FEDAPAY_WEBHOOK_SECRET)
}

export function isSameOriginRequest(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).origin === new URL(request.url).origin
  } catch {
    return false
  }
}

export async function requireFinanceStaff() {
  const session = await createSessionClient()
  const { data: { user } } = await session.auth.getUser()
  if (!user) return { error: 'unauthorized' as const }

  const { data: profile } = await session.from('profiles').select('role_id').eq('id', user.id).maybeSingle()
  if (!profile?.role_id) return { error: 'forbidden' as const }

  const { data: role } = await session.from('roles').select('name').eq('id', profile.role_id).maybeSingle()
  if (!role || !allowedRoles.includes(role.name)) return { error: 'forbidden' as const }
  return { user, role: role.name, session }
}

export function csvCell(value: unknown) {
  let text = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}
