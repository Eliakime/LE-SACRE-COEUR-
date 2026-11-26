'use client'

import { type FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowDownToLine, ArrowLeft, Check, ChevronDown, CircleDollarSign, ExternalLink, RefreshCw, Save, ShieldCheck, X } from 'lucide-react'
import type { PaymentDetails } from '@/lib/payments/server'

type AdminPayment = {
  id: string
  reservation_id: string | null
  booking_inquiry_id: string | null
  method: string
  amount_xof: number
  transaction_reference: string | null
  customer_transaction_reference: string | null
  status: string
  provider: string | null
  gateway_transaction_id: string | null
  created_at: string
  declared_at: string | null
  reviewed_at: string | null
  paid_at: string | null
  evidence_url: string | null
  guest: { reference?: string; booking_reference?: string; customer_name: string; customer_email: string; customer_phone: string; check_in: string; check_out: string } | null
}

type Props = { initialPayments: AdminPayment[]; initialSettings: PaymentDetails; fedapayConfigured: boolean; staffName: string }
const currency = new Intl.NumberFormat('fr-FR')
const date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
const paymentMethodLabels: Record<string, string> = { mtn_money: 'MTN Mobile Money', moov_money: 'Moov Money', celtiis_cash: 'Celtiis Cash', bank_transfer: 'Virement bancaire', fedapay: 'Carte bancaire · FedaPay' }
const statusLabel: Record<string, string> = {
  unpaid: 'Non réglé', declared: 'Déclaré · à vérifier', awaiting_verification: 'Vérification en cours',
  paid: 'Confirmé', confirmed: 'Confirmé', refused: 'Refusé', refunded: 'Remboursé', failed: 'Échec',
  deposit_received: 'Acompte reçu', partially_paid: 'Partiellement payé',
}

async function responseData(response: Response) {
  return response.json().catch(() => ({})) as Promise<Record<string, any>>
}

export function AdminPaymentsDashboard({ initialPayments, initialSettings, fedapayConfigured, staffName }: Props) {
  const router = useRouter()
  const [payments, setPayments] = useState(initialPayments)
  const [settings, setSettings] = useState(initialSettings)
  const [saving, setSaving] = useState(false)
  const [actionId, setActionId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const pendingCount = payments.filter((payment) => ['declared', 'awaiting_verification'].includes(payment.status)).length
  const received = payments.filter((payment) => ['paid', 'confirmed', 'deposit_received', 'partially_paid'].includes(payment.status)).reduce((total, payment) => total + payment.amount_xof, 0)

  function updateMobile(key: 'mtn' | 'moov' | 'celtiis', value: string) {
    setSettings((current) => ({ ...current, mobile_money: { ...current.mobile_money, [key]: { ...current.mobile_money[key], number: value } } }))
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const response = await fetch('/api/admin/payments', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) })
      const result = await responseData(response)
      if (!response.ok) throw new Error(result.error || 'Les coordonnées ne sont pas enregistrées.')
      setSettings(result.settings as PaymentDetails)
      setFeedback({ kind: 'success', text: 'Coordonnées enregistrées. Le site public affiche maintenant ces modalités.' })
      router.refresh()
    } catch (error) {
      setFeedback({ kind: 'error', text: error instanceof Error ? error.message : 'Enregistrement impossible.' })
    } finally {
      setSaving(false)
    }
  }

  async function review(payment: AdminPayment, action: 'start_verification' | 'confirm' | 'refuse' | 'refund' | 'record_provider_refund') {
    let reason: string | undefined
    const actionText = action === 'start_verification' ? 'prendre cette déclaration en charge' : action === 'confirm' ? 'confirmer le paiement' : action === 'refuse' ? 'refuser cette déclaration' : 'consigner le remboursement déjà effectué'
    if (action === 'refund' || action === 'record_provider_refund') {
      reason = window.prompt(action === 'record_provider_refund' ? 'Référence de remboursement FedaPay (ou note de confirmation) :' : 'Note obligatoire sur le remboursement :')?.trim()
      if (!reason || reason.length < 3) return
    }
    if (!window.confirm(`Voulez-vous ${actionText} de ${currency.format(payment.amount_xof)} F CFA ?`)) return

    setActionId(payment.id)
    setFeedback(null)
    try {
      const response = await fetch('/api/admin/payments/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_id: payment.id, action, reason }),
      })
      const result = await responseData(response)
      if (!response.ok) throw new Error(result.error || 'La modification a échoué.')
      setPayments((current) => current.map((item) => item.id === payment.id ? { ...item, status: result.status, reviewed_at: new Date().toISOString() } : item))
      setFeedback({ kind: 'success', text: `Statut mis à jour : ${statusLabel[result.status] ?? result.status}.` })
      router.refresh()
    } catch (error) {
      setFeedback({ kind: 'error', text: error instanceof Error ? error.message : 'La modification a échoué.' })
    } finally {
      setActionId(null)
    }
  }

  return <main className="admin-layout">
    <aside className="admin-sidebar"><Link href="/" className="admin-brand"><span className="brand-emblem">SC</span><span><strong>LE SACRÉ-CŒUR</strong><small>GESTION HÔTELIÈRE</small></span></Link><p className="sidebar-label">ESPACE DE TRAVAIL</p><Link href="/admin" className="sidebar-link"><ArrowLeft aria-hidden="true" />Vue d’ensemble</Link><a className="sidebar-link active" href="#payments"><CircleDollarSign aria-hidden="true" />Paiements<span className="sidebar-count">{pendingCount}</span></a><div className="sidebar-bottom"><div className="staff-profile"><span className="staff-avatar">{staffName.slice(0, 1).toUpperCase()}</span><div><strong>{staffName}</strong><small>Équipe financière</small></div></div><Link className="logout-button" href="/admin">Retour au tableau de bord</Link></div></aside>
    <section className="admin-main" id="payments"><header className="admin-topbar"><div><span className="admin-breadcrumb">Hôtel /</span> Paiements</div><div className="admin-top-actions"><span className="staff-role-pill"><ShieldCheck aria-hidden="true" />Accès comptable</span><Link href="/" className="view-site-link">Voir le site <ExternalLink aria-hidden="true" /></Link></div></header>
      <div className="admin-content"><div className="admin-welcome"><div><p className="eyebrow">SUIVI FINANCIER</p><h1>Paiements & vérification</h1><p>Déclarations, confirmations et remboursements consignés.</p></div><a className="primary-button finance-export" href="/api/admin/payments/export"><ArrowDownToLine aria-hidden="true" />Exporter les paiements</a></div>
        <div className="metric-grid finance-metrics"><article className="metric-card"><span className="metric-label">À vérifier</span><strong>{pendingCount}</strong><small>Déclarés par les clients</small></article><article className="metric-card"><span className="metric-label">Encaissé confirmé</span><strong>{currency.format(received)} F</strong><small>Vérifié par l’équipe</small></article><article className="metric-card"><span className="metric-label">Lignes affichées</span><strong>{payments.length}</strong><small>Jusqu’aux 250 plus récentes</small></article></div>
        {feedback && <p className={`admin-payment-feedback ${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.kind === 'success' && <Check aria-hidden="true" />}{feedback.text}</p>}
        <details className="finance-settings"><summary><span><strong>Coordonnées publiques & modes de paiement</strong><small>Modifiez uniquement les comptes officiels affichés au public.</small></span><ChevronDown aria-hidden="true" /></summary>
          <form onSubmit={saveSettings} className="finance-settings-form">
            <div className="finance-setting-group"><h2>Mobile money</h2>
              <label>MTN Mobile Money<input value={settings.mobile_money.mtn.number ?? ''} onChange={(event) => updateMobile('mtn', event.target.value)} maxLength={40} required /></label><label className="finance-toggle"><input type="checkbox" checked={settings.mobile_money.mtn.enabled} onChange={(event) => setSettings((current) => ({ ...current, mobile_money: { ...current.mobile_money, mtn: { ...current.mobile_money.mtn, enabled: event.target.checked } } }))} />Afficher et accepter MTN</label>
              <label>Moov Money<input value={settings.mobile_money.moov.number ?? ''} onChange={(event) => updateMobile('moov', event.target.value)} maxLength={40} required /></label><label className="finance-toggle"><input type="checkbox" checked={settings.mobile_money.moov.enabled} onChange={(event) => setSettings((current) => ({ ...current, mobile_money: { ...current.mobile_money, moov: { ...current.mobile_money.moov, enabled: event.target.checked } } }))} />Afficher et accepter Moov</label>
              <label>Celtiis Cash<input value={settings.mobile_money.celtiis.number ?? ''} onChange={(event) => updateMobile('celtiis', event.target.value)} maxLength={40} /></label><label className="finance-toggle"><input type="checkbox" checked={settings.mobile_money.celtiis.enabled} onChange={(event) => setSettings((current) => ({ ...current, mobile_money: { ...current.mobile_money, celtiis: { ...current.mobile_money.celtiis, enabled: event.target.checked } } }))} />Afficher et accepter Celtiis</label>
            </div>
            <div className="finance-setting-group"><h2>Virement bancaire</h2><label>Banque<input value={settings.bank_transfer.bank} onChange={(event) => setSettings((current) => ({ ...current, bank_transfer: { ...current.bank_transfer, bank: event.target.value } }))} maxLength={80} required /></label><label>Numéro de compte<input value={settings.bank_transfer.account_number} onChange={(event) => setSettings((current) => ({ ...current, bank_transfer: { ...current.bank_transfer, account_number: event.target.value } }))} maxLength={64} required /></label><label className="finance-toggle"><input type="checkbox" checked={settings.bank_transfer.enabled} onChange={(event) => setSettings((current) => ({ ...current, bank_transfer: { ...current.bank_transfer, enabled: event.target.checked } }))} />Afficher et accepter les virements</label></div>
            <div className="finance-setting-group"><h2>Contact officiel</h2><label>WhatsApp / téléphone<input value={settings.contact.whatsapp} onChange={(event) => setSettings((current) => ({ ...current, contact: { ...current.contact, whatsapp: event.target.value } }))} maxLength={40} required /></label><label>E-mail<input type="email" value={settings.contact.email} onChange={(event) => setSettings((current) => ({ ...current, contact: { ...current.contact, email: event.target.value } }))} maxLength={254} required /></label></div>
            <div className="finance-setting-group"><h2>Paiement en ligne</h2><label className="finance-toggle"><input type="checkbox" checked={settings.card.fedapay_enabled} disabled={!fedapayConfigured} onChange={(event) => setSettings((current) => ({ ...current, card: { ...current.card, fedapay_enabled: event.target.checked } }))} />Activer la page de paiement FedaPay</label><small>{fedapayConfigured ? 'Le mode et la clé sont configurés côté serveur.' : 'Pour activer : configurez FEDAPAY_SECRET_KEY et FEDAPAY_WEBHOOK_SECRET. FEDAPAY_ENVIRONMENT vaut sandbox par défaut; choisissez live pour la production.'}</small><label className="finance-toggle disabled"><input type="checkbox" checked={false} disabled />Kkiapay (non configuré)</label></div>
            <button className="primary-button finance-save" type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer les coordonnées'}<Save aria-hidden="true" /></button>
          </form>
        </details>
        <section className="finance-payment-list"><div className="finance-list-heading"><div><p className="eyebrow">JOURNAL DE PAIEMENT</p><h2>Vérifications récentes</h2></div><button type="button" className="finance-refresh" onClick={() => router.refresh()}><RefreshCw aria-hidden="true" />Actualiser</button></div>
          {payments.length ? <div className="finance-cards">{payments.map((payment) => <article className="finance-payment-card" key={payment.id}>
            <div className="finance-payment-card-top"><div><span className={`payment-status-chip status-${payment.status}`}>{statusLabel[payment.status] ?? payment.status}</span><small>{payment.guest?.reference ?? payment.guest?.booking_reference ?? 'Réservation'} · {date.format(new Date(payment.created_at))}</small></div><strong>{currency.format(payment.amount_xof)} F CFA</strong></div>
            <div className="finance-payment-person"><strong>{payment.guest?.customer_name ?? 'Client'}</strong><a href={`mailto:${payment.guest?.customer_email ?? ''}`}>{payment.guest?.customer_email ?? '—'}</a><a href={`tel:${payment.guest?.customer_phone ?? ''}`}>{payment.guest?.customer_phone ?? '—'}</a></div>
            <dl className="finance-payment-meta"><div><dt>Moyen</dt><dd>{paymentMethodLabels[payment.method] ?? payment.method.replaceAll('_', ' ')}</dd></div><div><dt>Référence transaction</dt><dd>{payment.customer_transaction_reference ?? payment.transaction_reference ?? payment.gateway_transaction_id ?? '—'}</dd></div><div><dt>Période</dt><dd>{payment.guest ? `${payment.guest.check_in} → ${payment.guest.check_out}` : '—'}</dd></div></dl>
            <div className="finance-payment-actions">{payment.evidence_url && <a className="evidence-link" href={payment.evidence_url} target="_blank" rel="noreferrer">Voir le justificatif <ExternalLink aria-hidden="true" /></a>}{payment.status === 'declared' && <button type="button" className="review-confirm" disabled={actionId === payment.id} onClick={() => review(payment, 'start_verification')}>Commencer la vérification</button>}{payment.status === 'awaiting_verification' && payment.provider && <span className="refund-note">En attente de confirmation automatique signée par le prestataire.</span>}{payment.status === 'awaiting_verification' && !payment.provider && <><button type="button" className="review-confirm" disabled={actionId === payment.id} onClick={() => review(payment, 'confirm')}><Check aria-hidden="true" /> Confirmer</button><button type="button" className="review-refuse" disabled={actionId === payment.id} onClick={() => review(payment, 'refuse')}><X aria-hidden="true" /> Refuser</button></>}{['paid', 'confirmed'].includes(payment.status) && payment.provider !== 'fedapay' && <button type="button" className="review-refuse" disabled={actionId === payment.id} onClick={() => review(payment, 'refund')}>Enregistrer un remboursement</button>}{payment.provider === 'fedapay' && ['paid', 'confirmed'].includes(payment.status) && <div className="provider-refund-action"><span className="refund-note">Remboursez via le tableau de bord FedaPay avant de consigner l’opération.</span><button type="button" className="review-refuse" disabled={actionId === payment.id} onClick={() => review(payment, 'record_provider_refund')}>Consigner le remboursement</button></div>}</div>
          </article>)}</div> : <div className="admin-empty"><span><CircleDollarSign aria-hidden="true" /></span><h3>Aucun paiement enregistré</h3><p>Les déclarations des clients apparaîtront ici pour vérification.</p></div>}
        </section>
        <p className="admin-security-note"><ShieldCheck aria-hidden="true" />Une déclaration client reste en attente jusqu’à vérification manuelle. Les paiements FedaPay sont confirmés uniquement après vérification du statut, du montant et de la devise par le serveur.</p>
      </div>
    </section>
  </main>
}
