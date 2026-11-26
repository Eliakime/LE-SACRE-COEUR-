import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, Hotel, ShieldCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { FirstAdminSetup } from '@/components/first-admin-setup'

type SetupPageProps = {
  searchParams: Promise<{ verified?: string; error?: string }>
}

export default async function AdminSetupPage({ searchParams }: SetupPageProps) {
  const params = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('role_id').eq('id', user.id).maybeSingle()
    const { data: role } = profile?.role_id
      ? await supabase.from('roles').select('name').eq('id', profile.role_id).maybeSingle()
      : { data: null }
    if (role && ['super_admin', 'admin', 'receptionist', 'hotel_manager', 'accountant', 'booking_agent'].includes(role.name)) {
      redirect('/admin')
    }
  }

  return (
    <main className="login-page setup-page">
      <Link className="login-back" href="/admin/login"><ArrowLeft aria-hidden="true" /> Retour à la connexion</Link>
      <section className="login-card setup-card" aria-labelledby="setup-title">
        <div className="login-mark"><Hotel aria-hidden="true" /></div>
        <p className="eyebrow">INITIALISATION SÉCURISÉE</p>
        <h1 id="setup-title">Premier accès administrateur</h1>
        <p className="login-copy">Créez le compte correspondant à l’adresse autorisée, puis confirmez-la depuis votre boîte e-mail. Aucun mot de passe n’est fourni ou enregistré par l’hôtel.</p>
        {params.verified === '1' && <p className="setup-notice" role="status">Adresse confirmée. Connectez-vous avec votre compte pour réclamer le premier accès administrateur.</p>}
        {params.error === 'verification' && <p className="form-error" role="alert">Le lien de vérification a expiré ou n’est plus valide. Recommencez la procédure.</p>}
        {user ? (
          <FirstAdminSetup email={user.email ?? ''} />
        ) : (
          <FirstAdminSetup />
        )}
        <p className="login-footnote"><ShieldCheck aria-hidden="true" /> Une seule adresse est autorisée. La promotion est vérifiée côté serveur et ne peut être effectuée qu’une seule fois.</p>
      </section>
    </main>
  )
}
