'use client';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import * as A from './actions';
import type { AdminResult, AdminRow } from './actions';

const ago = (ms: number | null) => {
  if (!ms) return '—';
  const d = new Date(ms), days = Math.floor((Date.now() - ms) / 86400000);
  return days < 1 ? 'aujourd\'hui' : days < 2 ? 'hier' : `${d.toLocaleDateString('fr-FR')}`;
};

export function AdminClient({ initial, meId, meName }: { initial: AdminRow[]; meId: string; meName: string }){
  const [rows, setRows] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(''), [email, setEmail] = useState('');
  const [inviteFor, setInviteFor] = useState<string | null>(null), [inviteEmail, setInviteEmail] = useState('');

  async function act(fn: () => Promise<AdminResult>, confirmText?: string){
    if (confirmText && !confirm(confirmText)) return false;
    setBusy(true); setMsg(null);
    const r = await fn();
    setBusy(false);
    if (!r.ok){ setMsg({ ok: false, text: r.error }); return false; }
    setRows(r.rows);
    if (r.message) setMsg({ ok: true, text: r.message });
    return true;
  }

  const status = (r: AdminRow) => !r.userId ? <span className="badge">Sans compte</span>
    : r.banned ? <span className="badge off">Désactivé</span>
    : r.twoFactor ? <span className="badge on">Actif</span>
    : <span className="badge warn" title="Le mot de passe ou la double authentification n'est pas encore configuré">Invité, pas encore connecté</span>;
  const orphans = rows.filter(r => !r.participantId);
  const freeParticipants = rows.filter(r => r.participantId && !r.userId);

  return <>
    <div className="topbar">
      <div><h1>Administration</h1><p className="sub">Participants, comptes, invitations et rôles</p></div>
      <div className="spacer" />
      <div className="userbox"><span>{meName}</span><a href="/">← Retour au suivi</a><a href="/securite">Mon compte</a>
        <a href="#" onClick={async e => { e.preventDefault(); await authClient.signOut(); location.href = '/connexion'; }}>Déconnexion</a></div>
    </div>
    {msg && <div className={`banner ${msg.ok ? 'ok' : 'err'}`} role={msg.ok ? 'status' : 'alert'}>{msg.text}<button aria-label="Fermer" onClick={() => setMsg(null)}>×</button></div>}

    <div className={`adminpage${busy ? ' busy' : ''}`}>
      <section>
        <h2 style={{ fontSize: 13, margin: '0 0 8px' }}>Ajouter un participant</h2>
        <form className="inlineform" onSubmit={async e => { e.preventDefault(); if (await act(() => A.addParticipant(name, email))){ setName(''); setEmail(''); } }}>
          <input placeholder="Nom affiché (ex. Leana)" required value={name} onChange={e => setName(e.target.value)} />
          <input type="email" placeholder="E-mail (facultatif : envoie l'invitation)" style={{ minWidth: 280 }} value={email} onChange={e => setEmail(e.target.value)} />
          <button className="ghbtn primary">Ajouter</button>
          <span className="hint">Sans e-mail : participant du planning sans accès à la plateforme (ex. « Équipe G2S »).</span>
        </form>
      </section>

      <section>
        <h2 style={{ fontSize: 13, margin: '0 0 8px' }}>Participants et comptes <span className="tcnt">{rows.length}</span></h2>
        <div className="box"><table className="tbl">
          <thead><tr><th>Participant</th><th>E-mail</th><th>État</th><th>Rôle</th><th className="num">Actions</th><th>Dernière connexion</th><th>Gestion</th></tr></thead>
          <tbody>{rows.map(r => {
            const me = r.userId === meId;
            return <tr key={(r.participantId || '') + (r.userId || '')}>
              <td><b>{r.name}</b>{me && <span className="hint"> (vous)</span>}{!r.participantId && <div className="hint">compte non relié à un participant</div>}</td>
              <td>{r.email || (inviteFor === r.participantId
                ? <form className="inlineform" onSubmit={async e => { e.preventDefault(); if (await act(() => A.inviteParticipant(r.participantId!, inviteEmail))){ setInviteFor(null); setInviteEmail(''); } }}>
                    <input type="email" required autoFocus placeholder="adresse@groupe-2s.com" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} />
                    <button className="ghbtn primary">Envoyer l&apos;invitation</button><button type="button" className="ghbtn" onClick={() => setInviteFor(null)}>Annuler</button>
                  </form>
                : <span className="hint">—</span>)}</td>
              <td>{status(r)}</td>
              <td>{r.role === 'admin' ? <span className="badge admin">Administrateur</span> : r.userId ? <span className="badge">Membre</span> : '—'}</td>
              <td className="num">{r.participantId ? r.tasks : '—'}</td>
              <td>{ago(r.lastSeen)}</td>
              <td>
                {r.participantId && !r.userId && inviteFor !== r.participantId && <button className="ghbtn primary" onClick={() => { setInviteFor(r.participantId); setInviteEmail(''); }}>Inviter</button>}
                {r.userId && !r.banned && <button className="ghbtn" onClick={() => act(() => A.sendLink(r.userId!))}>{r.twoFactor ? 'Envoyer un lien de mot de passe' : 'Renvoyer l\'invitation'}</button>}
                {r.userId && !r.banned && (r.role === 'admin'
                  ? <button className="ghbtn" onClick={() => act(() => A.setAdmin(r.userId!, false), `Retirer le rôle administrateur à ${r.name} ?`)}>Retirer admin</button>
                  : <button className="ghbtn" onClick={() => act(() => A.setAdmin(r.userId!, true), `Nommer ${r.name} administrateur ? Il ou elle pourra gérer tous les comptes.`)}>Nommer admin</button>)}
                {r.userId && r.twoFactor && !me && <button className="ghbtn" onClick={() => act(() => A.resetTwoFactor(r.userId!), `Réinitialiser la double authentification de ${r.name} (téléphone perdu ou changé) ? Il ou elle devra la reconfigurer à sa prochaine connexion.`)}>Réinitialiser la 2FA</button>}
                {r.userId && !me && (r.banned
                  ? <button className="ghbtn" onClick={() => act(() => A.setBanned(r.userId!, false))}>Réactiver</button>
                  : <button className="ghbtn warn" onClick={() => act(() => A.setBanned(r.userId!, true), `Désactiver le compte de ${r.name} ? Ses sessions seront fermées ; ses actions restent dans le planning.`)}>Désactiver</button>)}
                {r.participantId && <button className="ghbtn" onClick={() => { const n = prompt('Nouveau nom :', r.name); if (n && n.trim() !== r.name) act(() => A.renameParticipant(r.participantId!, n)); }}>Renommer</button>}
                {r.userId && !me && r.participantId && <button className="ghbtn warn" onClick={() => act(() => A.deleteAccount(r.userId!), `Supprimer le compte de ${r.name} ? Le participant reste dans le planning, sans accès.`)}>Supprimer le compte</button>}
                {r.participantId && !me && <button className="ghbtn warn" onClick={() => act(() => A.removeParticipant(r.participantId!), `Retirer ${r.name} du projet ?\nIl ou elle sera retiré(e) de ${r.tasks} action(s) et des comptes rendus, ses absences seront supprimées${r.userId ? ' et son compte supprimé' : ''}.`)}>Retirer du projet</button>}
                {!r.participantId && freeParticipants.length > 0 && <select defaultValue="" onChange={e => { if (e.target.value) act(() => A.linkAccount(r.userId!, e.target.value)); }}>
                  <option value="">Relier à un participant…</option>{freeParticipants.map(p => <option key={p.participantId} value={p.participantId!}>{p.name}</option>)}
                </select>}
                {!r.participantId && !me && <button className="ghbtn warn" onClick={() => act(() => A.deleteAccount(r.userId!), `Supprimer le compte ${r.email} ?`)}>Supprimer le compte</button>}
              </td>
            </tr>;
          })}</tbody>
        </table></div>
        <p className="hint" style={{ marginTop: 8 }}>
          L&apos;invitation est un lien valable 48 heures pour choisir son mot de passe ; la double authentification est ensuite configurée à la première connexion.
          {orphans.length > 0 && ' Les comptes non reliés à un participant n\'apparaissent pas dans le planning.'}
        </p>
      </section>
    </div>
  </>;
}
