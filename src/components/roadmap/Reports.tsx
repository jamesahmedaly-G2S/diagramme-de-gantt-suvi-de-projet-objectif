'use client';
import { useState } from 'react';
import { DAYS_FR, dayLabel, deliverables, fmtIso, isLate, parseDate, STATUS_LABEL, taskMatches } from './model';
import { Avatars, StatusIcon, useApp, useTaskTip } from './ui';

type Cat = 'all' | 'open' | 'late' | 'done';
const FL: Record<Cat, string> = { all: 'Tous', open: 'À venir', late: 'En retard', done: 'Livrés' };

export function Reports({ openReport }: { openReport: (id: string | null, fromTask?: string) => void }){
  const { data, d, filter, openTask } = useApp();
  const taskTip = useTaskTip();
  const [cat, setCat] = useState<Cat>('all');
  const q = filter.q.trim().toLowerCase();
  const crs = data.reports.filter(r => (!filter.people.size || r.participants.some(p => filter.people.has(p))) &&
      (!q || `${r.id} ${r.title} ${r.content.join(' ')} ${r.tasks.join(' ')} ${r.participants.join(' ')}`.toLowerCase().includes(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  // Comptes rendus prévus au planning et pas encore rédigés
  const planned = d.tasks.filter(t => taskMatches(d, filter, t) && /compte rendu/i.test(t.title) && t.status !== 'done' && !data.reports.some(r => r.tasks.includes(t.id)));
  const fmtLine = (s: string) => { const m = /^(Décision|Action|Point ouvert|Prochaine étape)\s*:\s*(.*)$/i.exec(s); return m ? <><span className="kw">{m[1]} :</span> {m[2]}</> : s; };

  const all = deliverables(d.tasks.filter(t => taskMatches(d, filter, t)));
  const catOf = (t: typeof all[number]['task']): Cat => t.status === 'done' ? 'done' : isLate(t) ? 'late' : 'open';
  const cnt: Record<Cat, number> = { all: all.length, open: 0, late: 0, done: 0 };
  all.forEach(x => cnt[catOf(x.task)]++);
  const key = (x: typeof all[number]) => x.task.endD ? +x.task.endD : 9e15;
  const shown = all.filter(x => cat === 'all' || catOf(x.task) === cat).sort((a, b) => key(a) - key(b));

  return <>
    <div className="panel">
      <section>
        <h2>Comptes rendus <span className="tcnt">{crs.length}</span><button className="ghbtn primary" onClick={() => openReport(null)}>+ Compte rendu</button></h2>
        {planned.length > 0 && <div className="hint" style={{ marginBottom: 8 }}>Prévus au planning, à rédiger :{' '}
          {planned.map(t => <span key={t.id} className="tag" title={`Rédiger : [${t.id}] ${t.title}`} onClick={() => openReport(null, t.id)}>{t.id} · {t.endD ? dayLabel(t.endD) : 'non planifié'}</span>)}</div>}
        {crs.length ? <div className="crlist">{crs.map(r => <article className="cr" key={r.id}>
          <div className="crh"><b>{r.title}</b><span className="hint">{r.id} · {DAYS_FR[parseDate(r.date).getDay()]} {fmtIso(r.date)}{r.updatedBy ? ` · par ${r.updatedBy}` : ''}</span>
            {r.participants.length > 0 && <><Avatars list={r.participants} /><span className="hint">{r.participants.join(', ')}</span></>}
            <span className="spacer" /><button className="ghbtn" onClick={() => openReport(r.id)}>Modifier</button></div>
          {r.tasks.length > 0 && <div className="crh">{r.tasks.map(id => d.byId[id]
            ? <span key={id} className="tag" onClick={() => openTask(id)} {...taskTip(d.byId[id])}>{id} · {d.byId[id].title}</span>
            : <span key={id} className="tag">{id} (supprimée)</span>)}</div>}
          {r.content.length ? <ul>{r.content.map((s, i) => <li key={i}>{fmtLine(s)}</li>)}</ul> : <span className="hint">Pas encore de contenu.</span>}
        </article>)}</div>
          : <div className="box"><div className="more">{data.reports.length ? 'Aucun compte rendu ne correspond au filtre.' : 'Aucun compte rendu pour l\'instant. Après un atelier ou un point d\'étape, cliquer sur « + Compte rendu ».'}</div></div>}
      </section>

      <section>
        <h2>Livrables <span className="hint">lus dans le détail des actions : lignes « Résultat attendu : … » ou « Livrable : … »</span></h2>
        <div className="viewtoggle" style={{ display: 'inline-flex', marginBottom: 8 }}>
          {(Object.keys(FL) as Cat[]).map(k => <button key={k} className={`ghbtn seg${cat === k ? ' active' : ''}`} onClick={() => setCat(k)}>{FL[k]} ({cnt[k]})</button>)}
        </div>
        {shown.length ? <div className="box"><table className="tbl">
          <thead><tr><th>Statut</th><th>Livrable attendu</th><th>Action</th><th>Responsable</th><th>Échéance</th></tr></thead>
          <tbody>{shown.map((x, i) => { const t = x.task; return <tr key={t.id + i} onClick={() => openTask(t.id)} {...taskTip(t)}>
            <td style={{ whiteSpace: 'nowrap' }}><span style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}><StatusIcon status={t.status} className="icon" />{catOf(t) === 'late' ? <span className="late">⚠ En retard</span> : STATUS_LABEL[t.status]}</span></td>
            <td>{x.text}</td><td><span className="tid">{t.id}</span> {t.title}</td>
            <td>{t.assignees.length ? t.assignees.join(', ') : '—'}</td><td style={{ whiteSpace: 'nowrap' }}>{t.endD ? dayLabel(t.endD) : 'non planifié'}</td>
          </tr>; })}</tbody>
        </table></div>
          : <div className="box"><div className="more">{all.length ? 'Aucun livrable dans cette catégorie.' : 'Aucun livrable : ajouter une ligne « Livrable : … » dans le détail d\'une action (✎).'}</div></div>}
      </section>
    </div>
    <div className="footer">{crs.length} compte(s) rendu(s) · {all.length} livrable(s), dont {cnt.done} livré(s) et {cnt.late} en retard{filter.people.size ? ` · filtre : ${[...filter.people].join(', ')}` : ''}</div>
  </>;
}
