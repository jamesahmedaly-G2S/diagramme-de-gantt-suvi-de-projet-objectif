'use client';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

export default function Page(){
  const [email, setEmail] = useState(''), [sent, setSent] = useState(false), [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent){
    e.preventDefault(); setBusy(true);
    await authClient.requestPasswordReset({ email: email.trim(), redirectTo: '/reinitialiser' });
    setBusy(false); setSent(true);   // même message que le compte existe ou non
  }
  return <main className="authpage"><form className="authcard" onSubmit={submit}>
    <h1>Mot de passe oublié</h1>
    {sent ? <p className="ok">Si un compte existe pour {email}, un e-mail avec un lien de changement de mot de passe vient d&apos;être envoyé. Le lien est valable 48 heures.</p> : <>
      <p className="muted">Saisissez votre adresse e-mail : vous recevrez un lien pour choisir un nouveau mot de passe.</p>
      <label>E-mail<input type="email" required autoFocus value={email} onChange={e => setEmail(e.target.value)} /></label>
      <button className="ghbtn primary" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer le lien'}</button>
    </>}
    <a href="/connexion">Retour à la connexion</a>
  </form></main>;
}
