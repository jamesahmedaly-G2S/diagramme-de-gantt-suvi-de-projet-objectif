'use client';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { frError } from '../connexion/LoginForm';

export function ResetForm({ token, invalid }: { token: string; invalid: boolean }){
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState('');
  const [err, setErr] = useState(''), [done, setDone] = useState(false), [busy, setBusy] = useState(false);
  if (invalid) return <div className="authcard">
    <h1>Lien invalide ou expiré</h1>
    <p className="muted">Ce lien a déjà servi ou a dépassé sa durée de validité (48 heures). Demandez un nouveau lien, ou une nouvelle invitation à un administrateur.</p>
    <a href="/mot-de-passe-oublie">Recevoir un nouveau lien</a>
  </div>;
  async function submit(e: React.FormEvent){
    e.preventDefault(); setErr('');
    if (pw.length < 10) return setErr('Le mot de passe doit faire au moins 10 caractères.');
    if (pw !== pw2) return setErr('Les deux mots de passe ne sont pas identiques.');
    setBusy(true);
    const { error } = await authClient.resetPassword({ newPassword: pw, token });
    setBusy(false);
    if (error) return setErr(frError(error));
    setDone(true);
  }
  if (done) return <div className="authcard">
    <h1>Mot de passe enregistré</h1>
    <p className="muted">Connectez-vous avec votre nouveau mot de passe. À la première connexion, vous configurerez la double authentification : gardez votre téléphone à portée de main.</p>
    <a className="ghbtn primary" href="/connexion" style={{ textAlign: 'center', textDecoration: 'none', color: '#fff', fontSize: 13 }}>Se connecter</a>
  </div>;
  return <form className="authcard" onSubmit={submit}>
    <h1>Choisir votre mot de passe</h1>
    <p className="muted">Au moins 10 caractères. Une phrase de quelques mots est plus facile à retenir et plus sûre qu&apos;un mot compliqué.</p>
    <label>Nouveau mot de passe<input type="password" autoComplete="new-password" required autoFocus value={pw} onChange={e => setPw(e.target.value)} /></label>
    <label>Confirmer le mot de passe<input type="password" autoComplete="new-password" required value={pw2} onChange={e => setPw2(e.target.value)} /></label>
    {err && <p className="err" role="alert">{err}</p>}
    <button className="ghbtn primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
  </form>;
}
