import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowDownToLine, ArrowRight, BedDouble, CalendarDays, CircleDollarSign, ClipboardList, Clock3, Hotel, LogOut, ShieldCheck, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { AdminThemeToggle } from '@/components/admin-theme-toggle'

const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
const currencyFormatter = new Intl.NumberFormat('fr-FR')

export default async function AdminPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/admin/login')

  const { data: profile } = await supabase.from('profiles').select('full_name, role_id').eq('id', user.id).maybeSingle()
  const { data: role } = profile?.role_id
    ? await supabase.from('roles').select('name, label').eq('id', profile.role_id).maybeSingle()
    : { data: null }
  const allowedRoles = ['super_admin', 'admin', 'receptionist', 'hotel_manager', 'accountant', 'booking_agent']
  if (!role || !allowedRoles.includes(role.name)) {
    return (
      <main className="admin-denied">
        <div className="admin-denied-card"><ShieldCheck aria-hidden="true" /><p className="eyebrow">ACCÈS RESTREINT</p><h1>Votre compte n’a pas encore d’accès équipe.</h1><p>Les rôles sont attribués par la direction. Contactez un administrateur si vous pensez qu’il s’agit d’une erreur.</p><Link className="primary-button" href="/">Retour au site</Link></div>
      </main>
    )
  }

  const today = new Date().toLocaleDateString('en-CA')
  const [{ data: inquiries }, inquiryCount, paymentsResult, confirmedResult, arrivalsResult] = await Promise.all([
    supabase.from('booking_inquiries').select('id, reference, customer_name, customer_email, customer_phone, room_category, check_in, check_out, adults, requested_rooms, created_at').order('created_at', { ascending: false }).limit(8),
    supabase.from('booking_inquiries').select('id', { count: 'exact', head: true }),
    ['super_admin', 'admin', 'accountant'].includes(role.name)
      ? supabase.from('payments').select('amount_xof, status')
      : Promise.resolve({ data: null, error: null }),
    supabase.from('reservations').select('id', { count: 'exact', head: true }).in('status', ['confirmed', 'checked_in', 'in_stay']),
    supabase.from('reservations').select('id', { count: 'exact', head: true }).eq('check_in', today).in('status', ['confirmed', 'checked_in']),
  ])
  const rows = inquiries ?? []
  const outstanding = inquiryCount.count ?? 0
  const confirmed = confirmedResult.count ?? 0
  const arrivals = arrivalsResult.count ?? 0
  const received = (paymentsResult.data ?? []).filter((payment) => payment.status === 'paid' || payment.status === 'deposit_received' || payment.status === 'partially_paid').reduce((total, payment) => total + (payment.amount_xof ?? 0), 0)

  return (
    <main className="admin-layout">
      <aside className="admin-sidebar">
        <Link href="/" className="admin-brand"><span className="brand-emblem"><Hotel aria-hidden="true" /></span><span><strong>LE SACRÉ-CŒUR</strong><small>GESTION HÔTELIÈRE</small></span></Link>
        <p className="sidebar-label">ESPACE DE TRAVAIL</p>
        <a className="sidebar-link active" href="#overview"><ClipboardList aria-hidden="true" />Vue d’ensemble</a>
        <a className="sidebar-link" href="#requests"><CalendarDays aria-hidden="true" />Demandes de séjour<span className="sidebar-count">{outstanding}</span></a>
        {['super_admin', 'admin', 'accountant'].includes(role.name) && <Link className="sidebar-link" href="/admin/payments"><CircleDollarSign aria-hidden="true" />Paiements</Link>}
        {['super_admin', 'admin', 'hotel_manager'].includes(role.name) && <a className="sidebar-link" href="#rooms"><BedDouble aria-hidden="true" />Chambres</a>}
        <div className="sidebar-bottom"><div className="staff-profile"><span className="staff-avatar">{(profile?.full_name ?? user.email ?? 'SC').slice(0, 1).toUpperCase()}</span><div><strong>{profile?.full_name || user.email}</strong><small>{role.label}</small></div></div><form action="/auth/signout" method="post"><button className="logout-button" type="submit"><LogOut aria-hidden="true" />Se déconnecter</button></form></div>
      </aside>
      <section className="admin-main" id="overview">
        <header className="admin-topbar"><div><span className="admin-breadcrumb">Hôtel /</span> Vue d’ensemble</div><div className="admin-top-actions"><AdminThemeToggle /><span className="staff-role-pill"><ShieldCheck aria-hidden="true" />{role.label}</span><Link href="/" className="view-site-link">Voir le site <ArrowRight aria-hidden="true" /></Link></div></header>
        <div className="admin-content"><div className="admin-welcome"><div><p className="eyebrow">ESPACE DE GESTION</p><h1>Bonjour{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}.</h1><p>Voici le point sur l’activité de l’hôtel aujourd’hui.</p></div><div className="date-chip"><CalendarDays aria-hidden="true" />{dateFormatter.format(new Date())}</div></div>
          <div className="metric-grid"><article className="metric-card"><span className="metric-icon blue"><ClipboardList aria-hidden="true" /></span><span className="metric-label">Demandes reçues</span><strong>{outstanding}</strong><small>Dernières demandes de séjour</small></article><article className="metric-card"><span className="metric-icon red"><Clock3 aria-hidden="true" /></span><span className="metric-label">Séjours confirmés</span><strong>{confirmed}</strong><small>Réservations validées par l’équipe</small></article><article className="metric-card" id="finance"><span className="metric-icon green"><CircleDollarSign aria-hidden="true" /></span><span className="metric-label">Encaissements vérifiés</span><strong>{['super_admin', 'admin', 'accountant'].includes(role.name) ? `${currencyFormatter.format(received)} F` : '—'}</strong><small>{['super_admin', 'admin', 'accountant'].includes(role.name) ? 'Paiements enregistrés et validés' : 'Accès comptable réservé'}</small></article><article className="metric-card"><span className="metric-icon gold"><Users aria-hidden="true" /></span><span className="metric-label">Arrivées aujourd’hui</span><strong>{arrivals}</strong><small>Parmi les demandes consultées</small></article></div>
          <section className="inquiry-panel" id="requests"><div className="panel-heading"><div><p className="eyebrow">SUIVI CLIENT</p><h2>Demandes récentes</h2></div><span className="panel-caption">Les nouvelles demandes arrivent en premier</span></div>
            {rows.length ? <div className="inquiry-table-wrap"><table className="inquiry-table"><thead><tr><th>Référence</th><th>Client</th><th>Dates</th><th>Type souhaité</th><th>Statut</th></tr></thead><tbody>{rows.map((item) => <tr key={item.id}><td><span className="reference-code">{item.reference}</span><small>{item.requested_rooms} chambre{item.requested_rooms > 1 ? 's' : ''} · {item.adults} adulte{item.adults > 1 ? 's' : ''}</small></td><td><strong>{item.customer_name}</strong><small>{item.customer_email}</small><a className="phone-link" href={`tel:${item.customer_phone}`}>{item.customer_phone}</a></td><td>{dateFormatter.format(new Date(`${item.check_in}T12:00:00`))}<small>au {dateFormatter.format(new Date(`${item.check_out}T12:00:00`))}</small></td><td>{item.room_category}</td><td><span className="status-badge"><i />À confirmer</span></td></tr>)}</tbody></table></div> : <div className="admin-empty"><span><ClipboardList aria-hidden="true" /></span><h3>Aucune demande pour le moment</h3><p>Les nouvelles demandes de séjour apparaîtront ici, dès qu’un visiteur aura rempli le formulaire.</p><Link href="/#reservation">Ouvrir le formulaire public <ArrowRight aria-hidden="true" /></Link></div>}
            <div className="panel-footer"><span>Les demandes ne sont pas des réservations confirmées.</span><a href="/#reservation">Voir le parcours public <ArrowRight aria-hidden="true" /></a></div>
          </section>
          <p className="admin-security-note"><ShieldCheck aria-hidden="true" />Accès protégé par votre rôle hôtelier. Les réservations et paiements ne sont jamais considérés comme confirmés sans validation par l’équipe.</p>
        </div>
      </section>
    </main>
  )
}
