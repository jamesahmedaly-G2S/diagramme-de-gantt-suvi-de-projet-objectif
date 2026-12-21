'use client';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

// Traduction des erreurs renvoyées par Better Auth
export function frError(e?: { code?: string; message?: string; status?: number } | null){
  const c = e?.code || '';
  if (/INVALID_EMAIL_OR_PASSWORD|INVALID_PASSWORD|CREDENTIAL/.test(c)) return 'E-mail ou mot de passe incorrect.';
  if (/BANNED/.test(c)) return 'Ce compte est désactivé. Contactez un administrateur.';
  if (/INVALID_CODE|INVALID_TWO_FACTOR|INVALID_BACKUP/.test(c)) return 'Code incorrect. Vérifiez l\'heure de votre téléphone et réessayez.';
  if (/LOCKED|TOO_MANY/.test(c) || e?.status === 429) return 'Trop de tentatives : patientez quelques minutes.';
  if (/INVALID_TOKEN|EXPIRED/.test(c)) return 'Lien invalide ou expiré : demandez-en un nouveau.';
  if (/PASSWORD_TOO_SHORT/.test(c)) return 'Mot de passe trop court (10 caractères minimum).';
  if (/PASSWORD_TOO_LONG/.test(c)) return 'Mot de passe trop long.';
  if (/TWO_FACTOR_COOKIE|INVALID_TWO_FACTOR_COOKIE/.test(c)) return 'Étape expirée : reconnectez-vous avec votre mot de passe.';
  return e?.message || 'Une erreur est survenue.';
}

export function LoginForm({ step: initialStep, error: initialError }: { step: 'password' | 'code'; error: string }){
  const [step, setStep] = useState(initialStep);
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [code, setCode] = useState(''), [backup, setBackup] = useState(false), [trust, setTrust] = useState(true);
  const [err, setErr] = useState(initialError), [busy, setBusy] = useState(false);

  async function signIn(e: React.FormEvent){
    e.preventDefault(); setBusy(true); setErr('');
    const { data, error } = await authClient.signIn.email({ email: email.trim(), password });
    setBusy(false);
    if (error) return setErr(frError(error));
    if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect){ setStep('code'); return; }
    location.href = '/';   // pas encore de 2FA : la page d'accueil renvoie vers sa configuration
  }
  async function verify(e: React.FormEvent){
    e.preventDefault(); setBusy(true); setErr('');
    const c = code.replace(/\s/g, '');
    const { error } = backup ? await authClient.twoFactor.verifyBackupCode({ code: c, trustDevice: trust }) : await authClient.twoFactor.verifyTotp({ code: c, trustDevice: trust });
    setBusy(false);
    if (error) return setErr(frError(error));
    location.href = '/';
  }

  if (step === 'code') return <form className="authcard" onSubmit={verify}>
    <h1>Double authentification</h1>
    <p className="muted">{backup ? 'Saisissez un de vos codes de secours. Chaque code ne sert qu\'une fois.' : 'Ouvrez votre application d\'authentification et saisissez le code à 6 chiffres affiché pour « Suivi de projet G2S ».'}</p>
    <input className="code" inputMode={backup ? 'text' : 'numeric'} autoComplete="one-time-code" autoFocus maxLength={backup ? 20 : 6} value={code} onChange={e => setCode(e.target.value)} aria-label="Code" />
    <label style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={trust} onChange={e => setTrust(e.target.checked)} /> Faire confiance à cet appareil pendant 30 jours</label>
    {err && <p className="err" role="alert">{err}</p>}
    <button className="ghbtn primary" disabled={busy || code.length < 6}>{busy ? 'Vérification…' : 'Valider'}</button>
    <div className="row">
      <a href="#" onClick={e => { e.preventDefault(); setBackup(b => !b); setCode(''); setErr(''); }}>{backup ? 'Utiliser l\'application' : 'Utiliser un code de secours'}</a>
      <span className="spacer" />
      <a href="/connexion">Recommencer</a>
    </div>
  </form>;

  return <form className="authcard" onSubmit={signIn}>
    <h1>Suivi de projet G2S</h1>
    <p className="muted">Connectez-vous avec l&apos;adresse e-mail de votre invitation.</p>
    <label>E-mail<input type="email" autoComplete="username" required autoFocus value={email} onChange={e => setEmail(e.target.value)} /></label>
    <label>Mot de passe<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
    {err && <p className="err" role="alert">{err}</p>}
    <button className="ghbtn primary" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
    <a href="/mot-de-passe-oublie">Mot de passe oublié ?</a>
  </form>;
}
