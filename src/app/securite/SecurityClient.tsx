'use client';
import { useState } from 'react';
import QRCode from 'qrcode';
import { authClient } from '@/lib/auth-client';
import { frError } from '../connexion/LoginForm';

function BackupCodes({ codes }: { codes: string[] }){
  const copy = () => navigator.clipboard?.writeText(codes.join('\n'));
  return <>
    <div className="codes">{codes.map(c => <span key={c}>{c}</span>)}</div>
    <div className="row"><button type="button" className="ghbtn" onClick={copy}>Copier les codes</button>
      <span className="muted">Rangez-les dans un endroit sûr (gestionnaire de mots de passe). Chaque code ne sert qu&apos;une fois.</span></div>
  </>;
}

export function SecurityClient({ name, email, enabled }: { name: string; email: string; enabled: boolean }){
  return enabled ? <Account name={name} email={email} /> : <Setup />;
}

// Première connexion : configuration obligatoire de la double authentification
function Setup(){
  const [step, setStep] = useState<'password' | 'scan' | 'codes'>('password');
  const [password, setPassword] = useState(''), [code, setCode] = useState('');
  const [qr, setQr] = useState(''), [secret, setSecret] = useState(''), [codes, setCodes] = useState<string[]>([]);
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);

  async function start(e: React.FormEvent){
    e.preventDefault(); setBusy(true); setErr('');
    const { data, error } = await authClient.twoFactor.enable({ password });
    setBusy(false);
    if (error || !data) return setErr(frError(error));
    if (!('totpURI' in data)) return setErr('Configuration inattendue : réessayez.');
    setQr(await QRCode.toDataURL(data.totpURI, { margin: 1, width: 200 }));
    setSecret(new URL(data.totpURI).searchParams.get('secret') || '');
    setCodes(data.backupCodes);
    setStep('scan');
  }
  async function verify(e: React.FormEvent){
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await authClient.twoFactor.verifyTotp({ code: code.replace(/\s/g, '') });
    setBusy(false);
    if (error) return setErr(frError(error));
    setStep('codes');
  }

  return <div className="authcard wide">
    <h1>Activer la double authentification</h1>
    <p className="muted">Obligatoire pour tous les comptes. Il vous faut une application d&apos;authentification sur votre téléphone : Microsoft Authenticator ou Google Authenticator.</p>
    {step === 'password' && <form onSubmit={start} style={{ display: 'contents' }}>
      <label>Confirmez votre mot de passe<input type="password" autoComplete="current-password" required autoFocus value={password} onChange={e => setPassword(e.target.value)} /></label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="ghbtn primary" disabled={busy}>{busy ? 'Préparation…' : 'Continuer'}</button>
    </form>}
    {step === 'scan' && <form onSubmit={verify} style={{ display: 'contents' }}>
      <ol className="steps">
        <li>Dans l&apos;application, ajoutez un compte et scannez ce QR code.</li>
        <li>Saisissez le code à 6 chiffres qu&apos;elle affiche.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="qr" src={qr} alt="QR code à scanner avec l'application d'authentification" width={200} height={200} />
      <p className="muted">Impossible de scanner ? Saisissez cette clé dans l&apos;application : <code style={{ userSelect: 'all' }}>{secret}</code></p>
      <input className="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={e => setCode(e.target.value)} aria-label="Code à 6 chiffres" />
      {err && <p className="err" role="alert">{err}</p>}
      <button className="ghbtn primary" disabled={busy || code.length < 6}>{busy ? 'Vérification…' : 'Activer'}</button>
    </form>}
    {step === 'codes' && <>
      <p className="ok">Double authentification activée.</p>
      <p className="muted">Voici vos codes de secours : ils permettent de vous connecter si vous perdez votre téléphone. Ils ne seront plus affichés.</p>
      <BackupCodes codes={codes} />
      <a className="ghbtn primary" href="/" style={{ textAlign: 'center', textDecoration: 'none', color: '#fff', fontSize: 13 }}>J&apos;ai rangé mes codes : accéder au suivi de projet</a>
    </>}
    <a href="#" onClick={async e => { e.preventDefault(); await authClient.signOut(); location.href = '/connexion'; }}>Se déconnecter</a>
  </div>;
}

// Compte déjà sécurisé : changer de mot de passe, régénérer les codes de secours
function Account({ name, email }: { name: string; email: string }){
  const [cur, setCur] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [busy, setBusy] = useState(false);
  const [bpw, setBpw] = useState(''), [codes, setCodes] = useState<string[]>([]);

  async function changePw(e: React.FormEvent){
    e.preventDefault(); setMsg(null);
    if (pw.length < 10) return setMsg({ ok: false, text: 'Le nouveau mot de passe doit faire au moins 10 caractères.' });
    if (pw !== pw2) return setMsg({ ok: false, text: 'Les deux mots de passe ne sont pas identiques.' });
    setBusy(true);
    const { error } = await authClient.changePassword({ currentPassword: cur, newPassword: pw, revokeOtherSessions: true });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: frError(error) });
    setCur(''); setPw(''); setPw2('');
    setMsg({ ok: true, text: 'Mot de passe changé. Vos autres sessions ont été fermées.' });
  }
  async function regen(e: React.FormEvent){
    e.preventDefault(); setMsg(null); setBusy(true);
    const { data, error } = await authClient.twoFactor.generateBackupCodes({ password: bpw });
    setBusy(false);
    if (error || !data) return setMsg({ ok: false, text: frError(error) });
    setBpw(''); setCodes(data.backupCodes);
  }

  return <div className="authcard wide">
    <div className="row"><h1>Mon compte</h1><span className="spacer" /><a href="/">← Retour au suivi</a></div>
    <p className="muted">{name} · {email} · double authentification active</p>
    {msg && <p className={msg.ok ? 'ok' : 'err'} role="status">{msg.text}</p>}
    <form onSubmit={changePw} style={{ display: 'contents' }}>
      <h2 style={{ fontSize: 14, margin: '8px 0 0' }}>Changer de mot de passe</h2>
      <label>Mot de passe actuel<input type="password" autoComplete="current-password" required value={cur} onChange={e => setCur(e.target.value)} /></label>
      <label>Nouveau mot de passe (10 caractères minimum)<input type="password" autoComplete="new-password" required value={pw} onChange={e => setPw(e.target.value)} /></label>
      <label>Confirmer<input type="password" autoComplete="new-password" required value={pw2} onChange={e => setPw2(e.target.value)} /></label>
      <button className="ghbtn primary" disabled={busy}>Changer le mot de passe</button>
    </form>
    <form onSubmit={regen} style={{ display: 'contents' }}>
      <h2 style={{ fontSize: 14, margin: '12px 0 0' }}>Nouveaux codes de secours</h2>
      <p className="muted">Les anciens codes ne fonctionneront plus. Téléphone perdu ? Un administrateur peut réinitialiser votre double authentification.</p>
      {codes.length ? <BackupCodes codes={codes} /> : <>
        <label>Mot de passe<input type="password" autoComplete="current-password" required value={bpw} onChange={e => setBpw(e.target.value)} /></label>
        <button className="ghbtn" disabled={busy}>Générer de nouveaux codes</button>
      </>}
    </form>
  </div>;
}
