'use client'

import { FormEvent, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, LoaderCircle, LockKeyhole } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export default function AdminLoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const supabase = createClient()
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) {
        if (signInError.code === 'email_not_confirmed') {
          setError('Confirmez votre adresse e-mail à partir du message reçu avant de vous connecter.')
        } else if (signInError.status === 429) {
          setError('Trop de tentatives. Patientez quelques minutes avant de réessayer.')
        } else if (signInError.code === 'invalid_credentials') {
          setError('Identifiants incorrects. Vérifiez votre adresse e-mail et votre mot de passe.')
        } else {
          setError('Connexion momentanément indisponible. Veuillez réessayer.')
        }
        return
      }
      router.replace('/admin')
      router.refresh()
    } catch {
      setError('Connexion momentanément indisponible. Veuillez réessayer.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="login-page">
      <Link className="login-back" href="/"><ArrowLeft aria-hidden="true" /> Retour au site</Link>
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-mark"><LockKeyhole aria-hidden="true" /></div>
        <p className="eyebrow">ESPACE ÉQUIPE</p>
        <h1 id="login-title">Bon retour parmi nous.</h1>
        <p className="login-copy">Connectez-vous avec votre compte hôtelier autorisé.</p>
        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="staff-email">Adresse e-mail</label>
          <input id="staff-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          <label htmlFor="staff-password">Mot de passe</label>
          <input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button login-submit" type="submit" disabled={pending}>
            {pending ? <LoaderCircle className="spin" aria-hidden="true" /> : null}
            Se connecter
          </button>
        </form>
        <p className="setup-login-link">Premier accès à l’espace équipe ? <Link href="/admin/setup">Créer le compte autorisé</Link></p>
        <p className="login-footnote">L’accès est réservé au personnel habilité. Les droits sont vérifiés côté serveur.</p>
      </section>
    </main>
  )
}
