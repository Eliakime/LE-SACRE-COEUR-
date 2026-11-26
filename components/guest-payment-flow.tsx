'use client'

import { FormEvent, useMemo, useState } from 'react'
import { ArrowRight, Check, Copy, ExternalLink, ShieldCheck } from 'lucide-react'
import type { PaymentDetails } from '@/lib/payments/server'

type BookingReceipt = {
  reference: string
  total_xof: number
  nights: number
  guest_token: string
}

type Props = {
  details: PaymentDetails
  fedapayAvailable: boolean
}

const currency = new Intl.NumberFormat('fr-FR')

async function readJson(response: Response) {
  return response.json().catch(() => ({})) as Promise<Record<string, any>>
}

export function BookingPaymentFlow({ details, fedapayAvailable }: Props) {
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [receipt, setReceipt] = useState<BookingReceipt | null>(null)
  const [copied, setCopied] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const arrival = String(data.get('check_in') ?? '')
    const departure = String(data.get('check_out') ?? '')
    if (!arrival || !departure || departure <= arrival) {
      setFeedback({ kind: 'error', text: 'La date de départ doit être après la date d’arrivée.' })
      return
    }

    setPending(true)
    setFeedback(null)
    try {
      const response = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(data.entries())),
      })
      const result = await readJson(response)
      if (!response.ok) throw new Error(result.error || 'Votre demande n’a pas pu être envoyée.')
      setReceipt(result as BookingReceipt)
      form.reset()
      setFeedback({ kind: 'success', text: 'Votre demande est enregistrée. Votre réservation reste à confirmer par l’équipe de l’hôtel.' })
    } catch (error) {
      setFeedback({ kind: 'error', text: error instanceof Error ? error.message : 'Votre demande n’a pas pu être envoyée.' })
    } finally {
      setPending(false)
    }
  }

  async function copyAccessCode() {
    if (!receipt) return
    try {
      await navigator.clipboard.writeText(receipt.guest_token)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setFeedback({ kind: 'error', text: 'La copie automatique n’est pas disponible sur cet appareil.' })
    }
  }

  return (
    <>
      <form className="booking-form" onSubmit={handleSubmit}>
        <div className="booking-fields">
          <label className="booking-field"><span>Arrivée</span><input required type="date" name="check_in" min={new Date().toISOString().slice(0, 10)} aria-label="Date d’arrivée" /></label>
          <label className="booking-field"><span>Départ</span><input required type="date" name="check_out" aria-label="Date de départ" /></label>
          <label className="booking-field"><span>Chambre souhaitée</span><select name="room_category" defaultValue="Chambre ventilée — Avec eau chaude" required aria-label="Catégorie souhaitée">
            <option>Chambre ventilée — Avec eau chaude</option><option>Chambre ventilée — Sans eau chaude</option><option>Chambre climatisée — Confort essentiel</option><option>Chambre climatisée — Avec grand lit</option><option>Ventilée, deux lits — Pour une personne</option><option>Ventilée, deux lits — Pour deux personnes</option>
          </select></label>
          <label className="booking-field compact-field"><span>Adultes</span><select name="adults" defaultValue="1" aria-label="Nombre d’adultes">{[1, 2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="booking-field compact-field"><span>Chambres</span><select name="requested_rooms" defaultValue="1" aria-label="Nombre de chambres">{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        </div>
        <div className="booking-contact-fields">
          <label><span className="sr-only">Nom complet</span><input name="customer_name" placeholder="Votre nom complet" autoComplete="name" minLength={2} maxLength={120} required /></label>
          <label><span className="sr-only">Adresse e-mail</span><input name="customer_email" type="email" placeholder="Adresse e-mail" autoComplete="email" maxLength={254} required /></label>
          <label><span className="sr-only">Téléphone</span><input name="customer_phone" type="tel" placeholder="Téléphone" autoComplete="tel" minLength={6} maxLength={40} required /></label>
          <label className="children-field"><span className="sr-only">Enfants</span><select name="children" defaultValue="0" aria-label="Nombre d’enfants">{[0, 1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} enfant{value > 1 ? 's' : ''}</option>)}</select></label>
          <label className="special-field"><span className="sr-only">Demandes particulières</span><input name="special_requests" placeholder="Une demande particulière ? (facultatif)" maxLength={2000} /></label>
          <button className="primary-button booking-submit" type="submit" disabled={pending}>{pending ? 'Envoi…' : 'Demander une réservation'}<ArrowRight aria-hidden="true" /></button>
        </div>
        {feedback && <p className={`form-feedback ${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.kind === 'success' && <Check aria-hidden="true" />}{feedback.text}</p>}
        <p className="booking-disclaimer">La demande est sans engagement. Le tarif est indicatif et aucun règlement ne confirme votre séjour tant que l’équipe n’a pas validé votre réservation.</p>
      </form>

      {receipt && <section className="guest-checkout" aria-labelledby="guest-checkout-title">
        <div className="guest-checkout-heading"><span className="guest-checkout-icon"><Check aria-hidden="true" /></span><div><p className="eyebrow">DEMANDE ENREGISTRÉE</p><h3 id="guest-checkout-title">Votre séjour, en toute confiance.</h3></div></div>
        <div className="guest-reference-row"><div><span>Votre référence</span><strong>{receipt.reference}</strong></div><div><span>Estimation · {receipt.nights} nuit{receipt.nights > 1 ? 's' : ''}</span><strong>{currency.format(receipt.total_xof)} F&nbsp; CFA</strong></div></div>
        <div className="guest-access-note"><ShieldCheck aria-hidden="true" /><p>Gardez votre code d’accès en lieu sûr pour suivre votre demande depuis la <a href="/payment">page de paiement</a>. Il ne s’agit pas d’un mot de passe de connexion.</p><button type="button" onClick={copyAccessCode}><Copy aria-hidden="true" />{copied ? 'Code copié' : 'Copier mon code'}</button></div>
        <PaymentDeclaration details={details} fedapayAvailable={fedapayAvailable} receipt={receipt} />
      </section>}
    </>
  )
}

type PaymentDeclarationProps = { details: PaymentDetails; fedapayAvailable: boolean; receipt: BookingReceipt }

function PaymentDeclaration({ details, fedapayAvailable, receipt }: PaymentDeclarationProps) {
  const [method, setMethod] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const methods = useMemo(() => [
    ...(details.mobile_money.mtn.enabled && details.mobile_money.mtn.number ? [{ id: 'mtn_money', label: details.mobile_money.mtn.label, instructions: `Envoyez le paiement au ${details.mobile_money.mtn.number}, puis indiquez ${receipt.reference} comme référence de réservation.` }] : []),
    ...(details.mobile_money.moov.enabled && details.mobile_money.moov.number ? [{ id: 'moov_money', label: details.mobile_money.moov.label, instructions: `Envoyez le paiement au ${details.mobile_money.moov.number}, puis indiquez ${receipt.reference} comme référence de réservation.` }] : []),
    ...(details.mobile_money.celtiis.enabled && details.mobile_money.celtiis.number ? [{ id: 'celtiis_cash', label: details.mobile_money.celtiis.label, instructions: `Envoyez le paiement au ${details.mobile_money.celtiis.number}, puis indiquez ${receipt.reference} comme référence de réservation.` }] : []),
    ...(details.bank_transfer.enabled ? [{ id: 'bank_transfer', label: 'Virement bancaire', instructions: `${details.bank_transfer.bank} · ${details.bank_transfer.account_number}. Mentionnez ${receipt.reference} dans le motif du virement.` }] : []),
  ], [details, receipt.reference])
  const selected = methods.find((item) => item.id === method)

  async function submitManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!method) return
    setPending(true)
    setMessage(null)
    try {
      const form = new FormData(event.currentTarget)
      form.set('reference', receipt.reference)
      form.set('access_token', receipt.guest_token)
      form.set('method', method)
      const response = await fetch('/api/payments/declare', { method: 'POST', body: form })
      const data = await readJson(response)
      if (!response.ok) throw new Error(data.error || 'La déclaration n’a pas pu être envoyée.')
      setMessage({ kind: 'success', text: 'Déclaré par vous · en attente de vérification par l’équipe.' })
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'La déclaration n’a pas pu être envoyée.' })
    } finally {
      setPending(false)
    }
  }

  async function startCardPayment() {
    setPending(true)
    setMessage(null)
    try {
      const response = await fetch('/api/payments/fedapay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ reference: receipt.reference, access_token: receipt.guest_token }),
      })
      const data = await readJson(response)
      if (!response.ok || typeof data.checkout_url !== 'string') throw new Error(data.error || 'Le paiement sécurisé n’est pas disponible.')
      window.location.assign(data.checkout_url)
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Le paiement sécurisé n’est pas disponible.' })
      setPending(false)
    }
  }

  return <div className="guest-payment-panel">
    <div className="guest-payment-title"><div><p className="eyebrow">PAIEMENT SÉCURISÉ</p><h4>Régler ou déclarer un paiement</h4></div><span className="secure-caption"><ShieldCheck aria-hidden="true" />Vérification avant confirmation</span></div>
    {fedapayAvailable && details.card.fedapay_enabled && <div className="hosted-checkout-card"><div><strong>Visa / Mastercard · FedaPay</strong><span>Redirection vers la page sécurisée du prestataire</span></div><button type="button" className="primary-button" onClick={startCardPayment} disabled={pending}>Payer {currency.format(receipt.total_xof)} F <ExternalLink aria-hidden="true" /></button></div>}
    {methods.length > 0 ? <form className="payment-declaration-form" onSubmit={submitManual}>
      <label className="payment-form-label" htmlFor="payment-method">Paiement par transfert</label>
      <select id="payment-method" value={method} onChange={(event) => setMethod(event.target.value)} required>
        <option value="" disabled>Choisir un moyen de paiement</option>
        {methods.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      {selected && <p className="payment-instruction">{selected.instructions} Montant indicatif&nbsp;: <strong>{currency.format(receipt.total_xof)} F CFA</strong>. Effectuez le règlement après confirmation des dates et du montant final par l’hôtel.</p>}
      <label className="payment-form-label" htmlFor="transaction-reference">Référence de transaction</label>
      <input id="transaction-reference" name="transaction_reference" minLength={3} maxLength={120} autoComplete="off" placeholder="Référence indiquée par votre opérateur" required />
      <label className="payment-form-label" htmlFor="payment-evidence">Justificatif (facultatif, 5 Mo max.)</label>
      <input id="payment-evidence" name="evidence" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
      <button className="primary-button payment-submit" type="submit" disabled={pending || !method}>{pending ? 'Enregistrement…' : 'Déclarer mon paiement'}<ArrowRight aria-hidden="true" /></button>
    </form> : !fedapayAvailable || !details.card.fedapay_enabled ? <p className="payment-instruction">Les paiements à distance ne sont pas configurés pour le moment. Contactez l’hôtel pour obtenir les modalités officielles.</p> : null}
    {message && <p className={`payment-result ${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>{message.kind === 'success' && <Check aria-hidden="true" />}{message.text}</p>}
    <p className="payment-safe-note">Ne partagez jamais votre code d’accès. Une déclaration ou un justificatif n’est pas une preuve de paiement confirmé.</p>
  </div>
}
