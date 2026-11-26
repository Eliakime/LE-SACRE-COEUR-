'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Copy, CreditCard, Landmark, MessageCircle, Phone, ShieldCheck, Smartphone } from 'lucide-react'
import type { PaymentDetails } from '@/lib/payments/server'

const currency = new Intl.NumberFormat('fr-FR')
const paymentMethodLabels: Record<string, string> = {
  mtn_money: 'MTN Mobile Money', moov_money: 'Moov Money', celtiis_cash: 'Celtiis Cash', bank_transfer: 'Virement bancaire', fedapay: 'Carte bancaire · FedaPay',
}
const paymentStatusLabels: Record<string, string> = {
  unpaid: 'Aucun paiement déclaré',
  declared: 'Déclaré par le client · à vérifier',
  awaiting_verification: 'En cours de vérification',
  deposit_received: 'Acompte reçu',
  partially_paid: 'Partiellement réglé',
  paid: 'Paiement confirmé',
  confirmed: 'Paiement confirmé',
  refused: 'Paiement refusé',
  refunded: 'Paiement remboursé',
  failed: 'Paiement non abouti',
}

function whatsappHref(phone: string) {
  const localDigits = phone.replace(/\D/g, '')
  return `https://wa.me/229${localDigits}`
}

export function PaymentDetailsCard({ details, compact = false }: { details: PaymentDetails; compact?: boolean }) {
  return <section className={compact ? 'official-payment-card compact' : 'official-payment-card'} aria-labelledby={compact ? 'official-payment-title-compact' : 'official-payment-title'}>
    <div className="official-payment-heading"><span className="official-payment-icon"><ShieldCheck aria-hidden="true" /></span><div><p className="eyebrow">COORDONNÉES OFFICIELLES</p><h2 id={compact ? 'official-payment-title-compact' : 'official-payment-title'}>Paiement en toute sérénité.</h2></div></div>
    <p className="official-payment-intro">Avant tout règlement, attendez la confirmation de votre demande par l’hôtel. Seuls les comptes ci-dessous sont officiels.</p>
    <div className="official-account-list">
      {details.mobile_money.mtn.enabled && details.mobile_money.mtn.number && <article><span className="official-account-icon"><Smartphone aria-hidden="true" /></span><div><small>{details.mobile_money.mtn.label}</small><strong>{details.mobile_money.mtn.number}</strong></div><CopyPaymentDetail value={details.mobile_money.mtn.number} /></article>}
      {details.mobile_money.moov.enabled && details.mobile_money.moov.number && <article><span className="official-account-icon"><Smartphone aria-hidden="true" /></span><div><small>{details.mobile_money.moov.label}</small><strong>{details.mobile_money.moov.number}</strong></div><CopyPaymentDetail value={details.mobile_money.moov.number} /></article>}
      {details.mobile_money.celtiis.enabled && details.mobile_money.celtiis.number && <article><span className="official-account-icon"><Smartphone aria-hidden="true" /></span><div><small>{details.mobile_money.celtiis.label}</small><strong>{details.mobile_money.celtiis.number}</strong></div><CopyPaymentDetail value={details.mobile_money.celtiis.number} /></article>}
      {details.bank_transfer.enabled && <article><span className="official-account-icon"><Landmark aria-hidden="true" /></span><div><small>{details.bank_transfer.bank} · Virement bancaire</small><strong>{details.bank_transfer.account_number}</strong></div><CopyPaymentDetail value={details.bank_transfer.account_number} /></article>}
    </div>
    <div className="official-payment-footnote"><CreditCard aria-hidden="true" /><p>Les paiements par transfert sont vérifiés par l’équipe. Une déclaration ou un reçu envoyé ne confirme pas automatiquement votre séjour.</p></div>
  </section>
}

export function ContactDetails({ details, compact = false }: { details: PaymentDetails; compact?: boolean }) {
  return <div className={compact ? 'official-contact-grid compact' : 'official-contact-grid'}>
    <a href={whatsappHref(details.contact.whatsapp)} target="_blank" rel="noreferrer"><span><MessageCircle aria-hidden="true" /></span><small>WhatsApp officiel</small><strong>{details.contact.whatsapp}</strong></a>
    <a href={`tel:+229${details.contact.whatsapp.replace(/\D/g, '')}`}><span><Phone aria-hidden="true" /></span><small>Téléphone</small><strong>{details.contact.whatsapp}</strong></a>
    <a href={`mailto:${details.contact.email}`}><span><ArrowRight aria-hidden="true" /></span><small>Adresse e-mail</small><strong className="contact-email">{details.contact.email}</strong></a>
  </div>
}

export function PublicContactPage({ details }: { details: PaymentDetails }) {
  return <main className="public-info-page">
    <header className="public-info-top"><Link href="/" className="public-info-back"><ArrowLeft aria-hidden="true" />Retour à l’hôtel</Link><span>HÔTEL LE SACRÉ-CŒUR</span></header>
    <div className="public-info-content">
      <p className="eyebrow">NOUS SOMMES À VOTRE ÉCOUTE</p><h1>Restons en <em>contact.</em></h1><p className="public-info-lead">Une question sur votre séjour, votre demande ou votre règlement ? L’équipe de l’Hôtel Le Sacré-Cœur vous répond directement.</p>
      <ContactDetails details={details} />
      <PaymentDetailsCard details={details} />
      <Link href="/#reservation" className="primary-button public-info-cta">Demander un séjour <ArrowRight aria-hidden="true" /></Link>
    </div>
    <footer className="public-info-footer">Servir avec joie · Hôtellerie au Bénin</footer>
  </main>
}

export type PaymentLookupResult = {
  reference: string
  total_xof: number | null
  payment_status: string
  payments: { method: string; amount_xof: number; status: string; transaction_reference: string | null; created_at: string; reviewed_at: string | null }[]
}

export function PaymentLookupPage({ details, initialReference = '', initialResult = null, paymentOutcome }: { details: PaymentDetails; initialReference?: string; initialResult?: PaymentLookupResult | null; paymentOutcome?: string }) {
  const [result, setResult] = useState<PaymentLookupResult | null>(initialResult)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [lastLookup, setLastLookup] = useState<{ reference: string; token: string } | null>(initialResult ? { reference: initialResult.reference, token: '' } : null)

  async function lookup(reference: string, token: string) {
    if (!reference || (!token && !initialResult)) {
      setError('Saisissez votre référence et le code d’accès remis après votre demande.')
      return
    }
    setPending(true)
    setError('')
    try {
      const response = token
        ? await fetch('/api/bookings/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reference: reference.trim(), token: token.trim() }),
            cache: 'no-store',
          })
        : await fetch(`/api/bookings/status?reference=${encodeURIComponent(reference.trim())}`, { cache: 'no-store' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Demande introuvable.')
      setResult(data as PaymentLookupResult)
      setLastLookup({ reference: reference.trim(), token })
    } catch (lookupError) {
      setResult(null)
      setError(lookupError instanceof Error ? lookupError.message : 'Impossible de consulter votre demande.')
    } finally {
      setPending(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    await lookup(String(values.get('reference') ?? ''), String(values.get('access_code') ?? ''))
  }

  const date = (value: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  const status = result?.payments[0]?.status ?? result?.payment_status ?? 'unpaid'

  return <main className="public-info-page payment-lookup-page">
    <header className="public-info-top"><Link href="/" className="public-info-back"><ArrowLeft aria-hidden="true" />Retour à l’hôtel</Link><span>HÔTEL LE SACRÉ-CŒUR</span></header>
    <div className="public-info-content payment-lookup-content">
      <p className="eyebrow">SUIVI PRIVÉ DE VOTRE DEMANDE</p><h1>Votre séjour, <em>en confiance.</em></h1><p className="public-info-lead">Retrouvez votre demande ou vérifiez l’état d’un paiement avec la référence et le code d’accès reçus après l’envoi du formulaire.</p>
      {paymentOutcome && <p className={`lookup-outcome ${paymentOutcome}`} role="status">{paymentOutcome === 'received' ? 'Paiement confirmé par FedaPay. La réservation reste soumise à validation par l’hôtel.' : paymentOutcome === 'failed' ? 'Le prestataire n’a pas confirmé ce paiement. Aucun paiement réussi n’a été enregistré.' : 'Le prestataire traite encore le paiement. Actualisez le suivi pour vérifier le statut.'}</p>}
      <form className="payment-lookup-form" onSubmit={handleSubmit}>
        <label>Référence de demande<input name="reference" defaultValue={initialReference} autoComplete="off" placeholder="Ex. SC-12345678AB" pattern="SC-[A-Za-z0-9]{8,16}" required /></label>
        <label>Code d’accès<input name="access_code" type="password" autoComplete="off" minLength={32} maxLength={256} required /></label>
        <button className="primary-button" type="submit" disabled={pending}>{pending ? 'Recherche…' : 'Consulter ma demande'}<ArrowRight aria-hidden="true" /></button>
      </form>
      {error && <p className="lookup-error" role="alert">{error}</p>}
      {result && <section className="lookup-result" aria-live="polite">
        <div className="lookup-result-heading"><div><small>Référence</small><strong>{result.reference}</strong></div><span className={`payment-status-chip status-${status}`}>{paymentStatusLabels[status] ?? status}</span></div>
        <div className="lookup-result-amount"><span>Montant estimatif du séjour</span><strong>{result.total_xof ? `${currency.format(result.total_xof)} F CFA` : 'À confirmer par l’hôtel'}</strong></div>
        {result.payments.length > 0 ? <div className="lookup-payment-history"><h2>Historique des paiements</h2>{result.payments.map((payment) => <article key={`${payment.created_at}-${payment.status}`}><div><strong>{paymentStatusLabels[payment.status] ?? payment.status}</strong><small>{paymentMethodLabels[payment.method] ?? payment.method.replaceAll('_', ' ')} · {date(payment.created_at)}</small>{payment.transaction_reference && <small>Référence : {payment.transaction_reference}</small>}</div><strong>{currency.format(payment.amount_xof)} F</strong></article>)}</div> : <p className="lookup-no-payment">Aucun paiement déclaré pour le moment. Votre demande reste à confirmer par l’équipe.</p>}
        {lastLookup && <button className="lookup-refresh" type="button" disabled={pending} onClick={() => lookup(lastLookup.reference, lastLookup.token)}><Check aria-hidden="true" />{pending ? 'Actualisation…' : 'Actualiser le statut'}</button>}
      </section>}
      <PaymentDetailsCard details={details} compact />
      <p className="payment-privacy-note"><ShieldCheck aria-hidden="true" />Votre code d’accès est privé. Ne le transmettez qu’à l’équipe officielle de l’hôtel.</p>
    </div>
    <footer className="public-info-footer">Besoin d’aide ? <Link href="/contact">Contactez l’équipe</Link></footer>
  </main>
}

export function CopyPaymentDetail({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }
  return <button type="button" className="copy-payment-detail" onClick={copy} aria-label={copied ? 'Copié' : 'Copier la coordonnée'}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}</button>
}
