'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { ArrowDown, ArrowRight, Clock3, Fan, HeartHandshake, Hotel, Menu, Snowflake, Sparkles, Waves, X } from 'lucide-react'
import { BookingPaymentFlow } from '@/components/guest-payment-flow'
import { ContactDetails, PaymentDetailsCard } from '@/components/payment-information'
import type { PaymentDetails } from '@/lib/payments/server'

const roomRates = [
  { title: 'Chambre ventilée', detail: 'Avec eau chaude', price: '9 500', icon: Fan },
  { title: 'Chambre ventilée', detail: 'Sans eau chaude', price: '8 500', icon: Fan },
  { title: 'Chambre climatisée', detail: 'Confort essentiel', price: '13 500', icon: Snowflake },
  { title: 'Chambre climatisée', detail: 'Avec grand lit', price: '16 500', icon: Snowflake },
  { title: 'Ventilée, deux lits', detail: 'Pour une personne', price: '7 500', icon: Fan },
  { title: 'Ventilée, deux lits', detail: 'Pour deux personnes', price: '14 500', icon: Fan },
]

const amenities = [
  { icon: HeartHandshake, title: 'Un accueil sincère', text: 'Une équipe attentive, à votre écoute dès votre arrivée.' },
  { icon: Waves, title: 'Le confort essentiel', text: 'Des options pensées pour que chacun trouve son équilibre.' },
  { icon: Clock3, title: 'À votre rythme', text: 'Partagez vos dates et vos préférences, nous vous répondons.' },
]

export function HotelSite({ paymentDetails, fedapayAvailable }: { paymentDetails: PaymentDetails; fedapayAvailable: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <main>
      <div className="topline"><span>HOSPITALITÉ & SÉRÉNITÉ</span><span className="topline-motto">Servir avec joie</span><span>BENIN · XOF</span></div>
      <header className="site-header">
        <Link className="brand" href="/" aria-label="Hôtel Le Sacré-Cœur, accueil" onClick={closeMenu}>
          <span className="brand-emblem"><Hotel aria-hidden="true" /></span>
          <span className="brand-copy"><strong>LE SACRÉ-CŒUR</strong><small>HÔTEL · SERVIR AVEC JOIE</small></span>
        </Link>
        <button className="mobile-menu-button" type="button" aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
        <nav className={menuOpen ? 'main-nav is-open' : 'main-nav'} aria-label="Navigation principale">
          <a href="#accueil" onClick={closeMenu}>Accueil</a><a href="#chambres" onClick={closeMenu}>Nos chambres</a><a href="#maison" onClick={closeMenu}>La maison</a><a href="#reunions" onClick={closeMenu}>Réunions</a><Link href="/payment" onClick={closeMenu}>Paiement</Link><Link href="/contact" onClick={closeMenu}>Contact</Link>
          <a className="nav-booking" href="#reservation" onClick={closeMenu}>Réserver <ArrowRight aria-hidden="true" /></a>
        </nav>
      </header>

      <section id="accueil" className="hero-section">
        <Image className="hero-image" src="/hotel-lobby.png" alt="Salon accueillant de l’Hôtel Le Sacré-Cœur, baigné de lumière naturelle" fill priority sizes="100vw" />
        <div className="hero-overlay" />
        <div className="hero-content">
          <p className="hero-kicker"><span /> UNE MAISON, UNE ATTENTION</p>
          <h1>Le plaisir de<br /><em>se sentir attendu.</em></h1>
          <p className="hero-description">Au Sacré-Cœur, chaque séjour commence par une rencontre et se poursuit avec une attention sincère.</p>
          <a href="#reservation" className="hero-link">Préparer mon séjour <ArrowDown aria-hidden="true" /></a>
        </div>
        <div className="hero-index"><span>01</span><i /> HÔTEL LE SACRÉ-CŒUR</div>
      </section>

      <section id="reservation" className="booking-section">
        <div className="booking-heading"><div><p className="eyebrow">VOTRE SÉJOUR, EN QUELQUES MOTS</p><h2>Parlons de votre venue.</h2></div><p>Donnez-nous vos dates et vos envies.<br />Nous prendrons le temps de vous répondre.</p></div>
        <BookingPaymentFlow details={paymentDetails} fedapayAvailable={fedapayAvailable} />
      </section>

      <section id="maison" className="welcome-section section-wrap">
        <div className="welcome-art"><div className="welcome-photo"><Image src="/hotel-lobby.png" alt="Détail du salon de l’hôtel, une atmosphère paisible et lumineuse" fill sizes="(max-width: 760px) 100vw, 48vw" /></div><div className="welcome-stamp"><Sparkles aria-hidden="true" /><span>Une hospitalité<br />qui vous ressemble</span></div></div>
        <div className="welcome-copy"><p className="eyebrow">BIENVENUE CHEZ VOUS</p><h2>Un séjour pensé<br />avec <em>le cœur.</em></h2><p>Plus qu’une adresse, une façon de vous recevoir. Nous croyons aux gestes simples, aux attentions justes et au plaisir de prendre soin de chaque visiteur.</p><p className="welcome-signature">Servir avec joie <span>—</span> notre promesse</p><a className="text-link" href="#services">Découvrir notre esprit <ArrowRight aria-hidden="true" /></a></div>
      </section>

      <section id="chambres" className="rooms-section">
        <div className="section-wrap"><div className="section-heading"><div><p className="eyebrow">NOS POSSIBILITÉS</p><h2>Le confort, à votre façon.</h2></div><p>Choisissez la configuration qui vous convient.<br />Chaque demande est confirmée par notre équipe.</p></div>
          <div className="room-grid">{roomRates.map((room, index) => { const Icon = room.icon; return <article className="room-card" key={`${room.title}-${room.detail}`}><div className="room-card-top"><span className="room-index">0{index + 1}</span><span className="room-icon"><Icon aria-hidden="true" /></span></div><div className="room-card-info"><h3>{room.title}</h3><p>{room.detail}</p><div className="room-rate"><strong>{room.price}</strong><span>FCFA <small>/ nuit · tarif indicatif</small></span></div><a href="#reservation" aria-label={`Demander ${room.title.toLowerCase()} ${room.detail.toLowerCase()}`} className="room-arrow"><ArrowRight aria-hidden="true" /></a></div></article> })}</div>
          <p className="rate-note">Tarifs de référence transmis par l’établissement. Disponibilité, prestations incluses et tarif final à confirmer avant toute réservation.</p>
        </div>
      </section>

      <section id="services" className="service-section section-wrap"><div className="service-intro"><p className="eyebrow">L’ESPRIT SACRÉ-CŒUR</p><h2>Les bonnes attentions<br />font les beaux séjours.</h2><p>Nous sommes là pour rendre votre venue simple, agréable et à votre image.</p></div><div className="service-list">{amenities.map((item, index) => { const Icon = item.icon; return <article className="service-item" key={item.title}><span className="service-number">0{index + 1}</span><div className="service-icon"><Icon aria-hidden="true" /></div><div><h3>{item.title}</h3><p>{item.text}</p></div><ArrowRight className="service-arrow" aria-hidden="true" /></article> })}</div></section>

      <section id="reunions" className="meeting-section"><div className="meeting-content"><div><p className="eyebrow light-eyebrow">SE RETROUVER & CONSTRUIRE</p><h2>Un cadre pour<br /><em>vos idées.</em></h2><p>Nos salles de conférence s’adaptent à vos rencontres professionnelles et à vos événements. Partagez-nous votre projet pour échanger sur les disponibilités.</p></div><div className="meeting-rates"><div><span>Salle ventilée</span><strong>150 000 <small>FCFA</small></strong></div><div><span>Salle climatisée</span><strong>200 000 <small>FCFA</small></strong></div><div><span>Salle VIP climatisée</span><strong>100 000 <small>FCFA</small></strong></div><a href="#contact">Parler de votre événement <ArrowRight aria-hidden="true" /></a><small>Tarifs indicatifs à confirmer. Capacités et équipements à préciser avec l’hôtel.</small></div></div><div className="meeting-decoration" aria-hidden="true">SC</div></section>

      <section id="paiement" className="payment-section section-wrap"><div className="payment-section-intro"><p className="eyebrow">RÉGLER EN TOUTE SIMPLICITÉ</p><h2>Des modalités<br />à votre convenance.</h2><p>Retrouvez vos coordonnées officielles et suivez le statut de votre demande en privé.</p><Link className="payment-tracking-link" href="/payment">Suivre un paiement <ArrowRight aria-hidden="true" /></Link></div><div className="payment-options"><PaymentDetailsCard details={paymentDetails} compact /><p className="payment-note">N’effectuez aucun versement avant la confirmation de votre réservation par notre équipe.</p></div></section>

      <section id="contact" className="contact-band"><div><p className="eyebrow light-eyebrow">VOTRE HISTOIRE COMMENCE ICI</p><h2>Et si on vous<br /><em>attendait déjà ?</em></h2><a href="#reservation" className="contact-cta">Parlons de votre séjour <ArrowRight aria-hidden="true" /></a></div><ContactDetails details={paymentDetails} compact /><div className="contact-ornament" aria-hidden="true"><Sparkles /></div></section>

      <footer className="site-footer"><div className="footer-main"><Link className="brand footer-brand" href="#accueil"><span className="brand-emblem"><Hotel aria-hidden="true" /></span><span className="brand-copy"><strong>LE SACRÉ-CŒUR</strong><small>HÔTEL · SERVIR AVEC JOIE</small></span></Link><p>Servir avec joie.<br />Vous accueillir avec le cœur.</p><div className="footer-official-details"><strong>Coordonnées officielles</strong>{paymentDetails.mobile_money.mtn.enabled && <span>MTN · {paymentDetails.mobile_money.mtn.number}</span>}{paymentDetails.mobile_money.moov.enabled && <span>Moov · {paymentDetails.mobile_money.moov.number}</span>}{paymentDetails.mobile_money.celtiis.enabled && paymentDetails.mobile_money.celtiis.number && <span>Celtiis · {paymentDetails.mobile_money.celtiis.number}</span>}{paymentDetails.bank_transfer.enabled && <span>{paymentDetails.bank_transfer.bank} · {paymentDetails.bank_transfer.account_number}</span>}<a href={`https://wa.me/229${paymentDetails.contact.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp · {paymentDetails.contact.whatsapp}</a><a href={`mailto:${paymentDetails.contact.email}`}>{paymentDetails.contact.email}</a></div><div className="footer-links"><a href="#chambres">Nos chambres</a><a href="#reunions">Salles de conférence</a><Link href="/payment">Paiement</Link><Link href="/contact">Contact</Link><Link href="/admin/login">Espace équipe</Link></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} Hôtel Le Sacré-Cœur</span><span>Hôtellerie · Bénin</span><a href="#accueil">Retour en haut ↑</a></div></footer>
    </main>
  )
}
