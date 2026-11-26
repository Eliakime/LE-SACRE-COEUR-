'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type FirstAdminSetupProps = { email?: string }

export function FirstAdminSetup({ email }: FirstAdminSetupProps) {
  const router = useRouter()
  const [address, setAddress] = useState(email ?? '')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function signUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    setMessage('')
    try {
      const supabase = createClient()
      const { error: signupError } = await supabase.auth.signUp({
        email: address.trim(),
        password,
        options: {
          emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${window.location.origin}/auth/callback`,
        },
      })
      if (signupError) {
        if (signupError.status === 429) setError('Trop de demandes. Patientez quelques minutes puis réessayez.')
        else if (signupError.code === 'weak_password') setError('Choisissez un mot de passe plus robuste.')
        else setError('Impossible de terminer la demande avec ces informations. Vérifiez votre adresse ou connectez-vous si vous avez déjà un compte.')
      } else {
        setMessage('Si cette adresse peut créer un compte, un e-mail de confirmation vient d’être envoyé. Confirmez-la avant de poursuivre.')
        setPassword('')
      }
    } catch {
      setError('Service indisponible pour le moment. Veuillez réessayer.')
    } finally {
      setPending(false)
    }
  }

  async function claimAccess() {
    setPending(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/admin/bootstrap', { method: 'POST', headers: { 'Content-Type': 'application/json' } })
      const result = await response.json()
      if (!response.ok) {
        setError(result.error ?? 'Le premier accès ne peut pas être accordé à ce compte.')
        return
      }
      router.replace('/admin')
      router.refresh()
    } catch {
      setError('Service indisponible pour le moment. Veuillez réessayer.')
    } finally {
      setPending(false)
    }
  }

  if (email) {
    return (
      <div className="setup-actions">
        <p className="setup-identity">Connecté en tant que <strong>{email}</strong></p>
        <button className="primary-button login-submit" type="button" onClick={claimAccess} disabled={pending}>
          {pending ? <LoaderCircle className="spin" aria-hidden="true" /> : null}
          Réclamer le premier accès
        </button>
        <form action="/auth/signout" method="post"><button className="setup-secondary" type="submit">Utiliser un autre compte</button></form>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    )
  }

  return (
    <form className="login-form" onSubmit={signUp}>
      <label htmlFor="setup-email">Adresse e-mail</label>
      <input id="setup-email" type="email" autoComplete="email" required value={address} onChange={(event) => setAddress(event.target.value)} />
      <label htmlFor="setup-password">Créer un mot de passe</label>
      <input id="setup-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
      <p className="setup-hint">Utilisez votre mot de passe personnel et ne le partagez jamais.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="setup-notice" role="status">{message}</p>}
      <button className="primary-button login-submit" type="submit" disabled={pending}>
        {pending ? <LoaderCircle className="spin" aria-hidden="true" /> : null}
        Créer le compte et envoyer le lien
      </button>
    </form>
  )
}
