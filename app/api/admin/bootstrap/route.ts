import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: 'Requête non autorisée.' }, { status: 403 })
  }

  const allowedEmail = process.env.HOTEL_FIRST_ADMIN_EMAIL?.trim().toLowerCase()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!allowedEmail || !serviceRoleKey) {
    return NextResponse.json({ error: 'La configuration du premier accès est indisponible.' }, { status: 503 })
  }

  const sessionClient = await createClient()
  const { data: { user }, error: authError } = await sessionClient.auth.getUser()
  if (authError || !user || !user.email_confirmed_at) {
    return NextResponse.json({ error: 'Connectez-vous avec une adresse vérifiée pour continuer.' }, { status: 401 })
  }

  const adminClient = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceRoleKey,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
  const { data, error } = await adminClient.rpc('claim_first_super_admin', {
    p_user_id: user.id,
    p_allowed_email: allowedEmail,
  })

  if (error) {
    return NextResponse.json({ error: 'La validation du premier accès a échoué. Réessayez ultérieurement.' }, { status: 503 })
  }
  if (!data) {
    return NextResponse.json({ error: 'Ce compte ne peut pas obtenir le premier accès administrateur.' }, { status: 403 })
  }

  return NextResponse.json({ success: true })
}
