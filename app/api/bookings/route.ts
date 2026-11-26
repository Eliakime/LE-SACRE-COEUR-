import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getGuestBooking, hashGuestToken } from '@/lib/payments/server'

const roomRates: Record<string, number> = {
  'Chambre ventilée — Avec eau chaude': 9500,
  'Chambre ventilée — Sans eau chaude': 8500,
  'Chambre climatisée — Confort essentiel': 13500,
  'Chambre climatisée — Avec grand lit': 16500,
  'Ventilée, deux lits — Pour une personne': 7500,
  'Ventilée, deux lits — Pour deux personnes': 14500,
}

export async function POST(request: NextRequest) {
  let input: Record<string, unknown>
  try {
    input = await request.json()
  } catch {
    return NextResponse.json({ error: 'Le formulaire est invalide.' }, { status: 400 })
  }

  const customerName = typeof input.customer_name === 'string' ? input.customer_name.trim() : ''
  const customerEmail = typeof input.customer_email === 'string' ? input.customer_email.trim().toLowerCase() : ''
  const customerPhone = typeof input.customer_phone === 'string' ? input.customer_phone.trim() : ''
  const roomCategory = typeof input.room_category === 'string' ? input.room_category : ''
  const checkIn = typeof input.check_in === 'string' ? input.check_in : ''
  const checkOut = typeof input.check_out === 'string' ? input.check_out : ''
  const adults = Number(input.adults)
  const children = Number(input.children)
  const requestedRooms = Number(input.requested_rooms)
  const specialRequests = typeof input.special_requests === 'string' ? input.special_requests.trim().slice(0, 2000) : ''

  if (customerName.length < 2 || customerName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) || customerEmail.length > 254 || customerPhone.length < 6 || customerPhone.length > 40) {
    return NextResponse.json({ error: 'Vérifiez votre nom, votre adresse e-mail et votre téléphone.' }, { status: 400 })
  }
  if (!(roomCategory in roomRates) || !/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) {
    return NextResponse.json({ error: 'Les dates ou la catégorie de chambre sont invalides.' }, { status: 400 })
  }
  const arrival = new Date(`${checkIn}T00:00:00.000Z`)
  const departure = new Date(`${checkOut}T00:00:00.000Z`)
  const nights = (departure.getTime() - arrival.getTime()) / 86_400_000
  if (!Number.isInteger(nights) || nights < 1 || nights > 365 || checkIn < new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: 'Choisissez une date d’arrivée à venir et un séjour de 1 à 365 nuits.' }, { status: 400 })
  }
  if (!Number.isInteger(adults) || adults < 1 || adults > 6 || !Number.isInteger(children) || children < 0 || children > 5 || !Number.isInteger(requestedRooms) || requestedRooms < 1 || requestedRooms > 5) {
    return NextResponse.json({ error: 'Le nombre de voyageurs ou de chambres est invalide.' }, { status: 400 })
  }

  const totalXof = nights * requestedRooms * roomRates[roomCategory]
  if (!Number.isSafeInteger(totalXof) || totalXof <= 0) return NextResponse.json({ error: 'Le montant calculé est invalide.' }, { status: 400 })

  const guestToken = randomBytes(32).toString('base64url')
  const admin = createAdminClient()
  const { data, error } = await admin.from('booking_inquiries').insert({
    customer_name: customerName,
    customer_email: customerEmail,
    customer_phone: customerPhone,
    room_category: roomCategory,
    check_in: checkIn,
    check_out: checkOut,
    adults,
    children,
    requested_rooms: requestedRooms,
    special_requests: specialRequests || null,
    total_xof: totalXof,
    payment_status: 'unpaid',
    guest_token_hash: hashGuestToken(guestToken),
  }).select('id,reference').single()

  if (error || !data) return NextResponse.json({ error: 'La demande n’a pas pu être enregistrée. Réessayez ou contactez l’hôtel.' }, { status: 500 })

  return NextResponse.json({
    reference: data.reference,
    total_xof: totalXof,
    nights,
    guest_token: guestToken,
    message: 'Votre demande est enregistrée. La réservation reste à confirmer par l’équipe.',
  }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}

