'use client';
import { useEffect, useState } from 'react';
import { deleteReport, deleteTask, saveReport, saveTask } from '@/app/actions';
import type { Segment, Status } from '@/lib/types';
import { addDays, isoDate, parseDate, todayD } from './model';
import { Avatar, useApp } from './ui';

function Modal({ title, children, foot, onClose }: { title: string; children: React.ReactNode; foot: React.ReactNode; onClose: () => void }){
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return <div className="modal-bg" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
      <h2>{title}</h2>
      <div className="mbody">{children}</div>
      <div className="mfoot">{foot}</div>
    </div>
  </div>;
}

function PeopleChecks({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }){
  const { d } = useApp();
  if (!d.participants.length) return <span className="hint">aucun participant : un administrateur doit en ajouter</span>;
  return <div className="checks">{d.participants.map(p => <label key={p}>
    <input type="checkbox" checked={value.includes(p)} onChange={e => onChange(e.target.checked ? [...value, p] : value.filter(x => x !== p))} /><Avatar p={p} /> {p}
  </label>)}</div>;
}

// ───────────── Tâche : ajout / modification / suppression ─────────────
export function TaskEditor({ id, defaultEpic, onClose }: { id: string | null; defaultEpic?: string; onClose: () => void }){
  const { data, d, filter, mutate } = useApp();
  const t = id ? data.tasks.find(x => x.id === id) : undefined;
  const stages = d.stages.map(s => s.epic);
  const suggestId = (epic: string) => {
    const same = data.tasks.filter(x => x.epic === epic).map(x => /^(.*?)(\d+)$/.exec(x.id)).filter(Boolean) as RegExpExecArray[];
    const prefix = same.length ? same[same.length - 1][1] : 'NEW-', width = same.length ? same[same.length - 1][2].length : 2;
    let n = Math.max(0, ...data.tasks.map(x => { const m = /^(.*?)(\d+)$/.exec(x.id); return m && m[1] === prefix ? +m[2] : 0; })) + 1;
    while (data.tasks.some(x => x.id === prefix + String(n).padStart(width, '0'))) n++;
    return prefix + String(n).padStart(width, '0');
  };
  const epic0 = t ? t.epic : (defaultEpic && stages.includes(defaultEpic) ? defaultEpic : stages.filter(s => !d.stages.find(m => m.epic === s)?.special).pop() || '');
  const last = data.tasks.filter(x => x.epic === epic0).pop();
  const td = todayD(), defDay = isoDate(d.minD && td < d.minD ? d.minD : td);
  const [f, setF] = useState(() => ({
    id: t ? t.id : suggestId(epic0), title: t?.title || '', epic: epic0, theme: t ? t.theme || '' : last?.theme || '', subtheme: t ? t.subtheme || '' : last?.subtheme || '',
    assignees: t ? [...t.assignees] : [...filter.people], segments: (t ? t.segments : [[defDay, defDay]]) as Segment[], status: (t?.status || 'todo') as Status,
    deps: t ? [...t.deps] : [], flux: t?.flux || '', priority: t?.priority || '', phase: t?.phase || '', issueNum: t?.issueNum || '', special: t?.special || '',
    notes: t ? t.notes.join('\n') : '',
  }));
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF(x => ({ ...x, [k]: v }));
  const opts = (vals: (string | undefined)[]) => [...new Set(vals.filter(Boolean))].map(v => <option key={v} value={v} />);

  async function save(){
    const segs: Segment[] = [];
    for (const [s, e] of f.segments){
      if (!s && !e) continue;
      if (!s) return setErr('Chaque morceau de dates doit avoir une date de début.');
      if ((e || s) < s) return setErr('Une date de fin est avant la date de début.');
      segs.push([s, e || s]);
    }
    setBusy(true); setErr('');
    const res = await saveTask({ ...f, segments: segs, notes: f.notes.split('\n').map(s => s.trim()).filter(Boolean) }, t ? t.id : null, t ? t.updatedAt : null);
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    await mutate(async () => res, t ? `Tâche ${f.id} enregistrée.` : `Tâche ${f.id} ajoutée.`);
    onClose();
  }
  async function remove(){
    if (!t) return;
    const used = data.tasks.filter(x => x.deps.includes(t.id)).map(x => x.id);
    if (!confirm(`Supprimer la tâche ${t.id} ?` + (used.length ? `\nElle sera retirée des dépendances de : ${used.join(', ')}.` : ''))) return;
    setBusy(true);
    if (await mutate(() => deleteTask(t.id), `Tâche ${t.id} supprimée.`)) onClose();
    setBusy(false);
  }

  return <Modal title={t ? `Modifier [${t.id}]` : 'Nouvelle tâche'} onClose={onClose} foot={<>
    {t && <button className="ghbtn warn" onClick={remove} disabled={busy}>Supprimer</button>}
    <span className="merr">{err}</span>
    <button className="ghbtn" onClick={onClose}>Annuler</button>
    <button className="ghbtn primary" onClick={save} disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
  </>}>
    <label className="fl" htmlFor="m-id">Identifiant *</label><input type="text" id="m-id" value={f.id} onChange={e => set('id', e.target.value)} />
    <label className="fl" htmlFor="m-name">Titre *</label><input type="text" id="m-name" autoFocus value={f.title} onChange={e => set('title', e.target.value)} />
    <label className="fl" htmlFor="m-epic">Étape *</label>
    <div><input type="text" id="m-epic" list="m-epics" value={f.epic} onChange={e => { const v = e.target.value; setF(x => ({ ...x, epic: v, ...(t ? {} : { id: suggestId(v) }) })); }} /><datalist id="m-epics">{opts(stages)}</datalist></div>
    <label className="fl" htmlFor="m-theme">Thème</label><div><input type="text" id="m-theme" list="m-themes" value={f.theme} onChange={e => set('theme', e.target.value)} /><datalist id="m-themes">{opts(data.tasks.map(x => x.theme))}</datalist></div>
    <label className="fl" htmlFor="m-subtheme">Sous-thème</label><div><input type="text" id="m-subtheme" list="m-subthemes" value={f.subtheme} onChange={e => set('subtheme', e.target.value)} /><datalist id="m-subthemes">{opts(data.tasks.map(x => x.subtheme))}</datalist></div>
    <label className="fl">Participants</label><PeopleChecks value={f.assignees} onChange={v => set('assignees', v)} />
    <label className="fl">Dates</label>
    <div>
      <div className="segs">{f.segments.map(([s, e], i) => <div className="inline seg-row" key={i}>
        <span className="hint">du</span><input type="date" value={s} onChange={ev => { const v = ev.target.value; set('segments', f.segments.map((x, j): Segment => j === i ? [v, !x[1] || x[1] < v ? v : x[1]] : x)); }} />
        <span className="hint">au</span><input type="date" value={e} onChange={ev => set('segments', f.segments.map((x, j): Segment => j === i ? [x[0], ev.target.value] : x))} />
        <button className="xbtn" type="button" title="Retirer ce morceau" onClick={() => set('segments', f.segments.filter((_, j) => j !== i))}>×</button>
      </div>)}</div>
      <div className="inline" style={{ marginTop: 6 }}>
        <button className="ghbtn" type="button" onClick={() => { const l = f.segments.at(-1)?.[1]; const n = l ? isoDate(addDays(parseDate(l), 1)) : ''; set('segments', [...f.segments, [n, n]]); }}>+ Morceau de dates</button>
        <span className="hint">aucun morceau = non planifié</span>
      </div>
    </div>
    <label className="fl" htmlFor="m-status">Statut</label>
    <select id="m-status" value={f.status} onChange={e => set('status', e.target.value as Status)}><option value="todo">À faire</option><option value="in_progress">En cours</option><option value="done">Fait</option></select>
    <label className="fl">Dépend de</label>
    <div className="deplist">{data.tasks.filter(x => !t || x.id !== t.id).map(x => <label key={x.id} title={x.title}>
      <input type="checkbox" checked={f.deps.includes(x.id)} onChange={e => set('deps', e.target.checked ? [...f.deps, x.id] : f.deps.filter(y => y !== x.id))} /><b>{x.id}</b> {x.title}
    </label>)}</div>
    <label className="fl" htmlFor="m-flux">Flux</label><input type="text" id="m-flux" value={f.flux} onChange={e => set('flux', e.target.value)} />
    <label className="fl" htmlFor="m-priority">Priorité</label><input type="text" id="m-priority" value={f.priority} onChange={e => set('priority', e.target.value)} />
    <label className="fl" htmlFor="m-phase">Phase</label><input type="text" id="m-phase" value={f.phase} onChange={e => set('phase', e.target.value)} />
    <label className="fl" htmlFor="m-issue">N° d&apos;issue</label><input type="text" id="m-issue" value={f.issueNum} onChange={e => set('issueNum', e.target.value)} />
    <label className="fl" htmlFor="m-special">Type</label>
    <select id="m-special" value={f.special} onChange={e => set('special', e.target.value)}><option value="">Tâche normale</option><option value="doc">Documentation (📄)</option><option value="test">Recettage (🧪)</option></select>
    <label className="fl" htmlFor="m-notes">Détail</label><textarea id="m-notes" placeholder="Un sous-point par ligne. « Livrable : … » ajoute un livrable." value={f.notes} onChange={e => set('notes', e.target.value)} />
  </Modal>;
}

// ───────────── Compte rendu ─────────────
export function ReportEditor({ id, fromTask, onClose }: { id: string | null; fromTask?: string; onClose: () => void }){
  const { data, d, filter, mutate } = useApp();
  const r = id ? data.reports.find(x => x.id === id) : undefined;
  const src = fromTask ? d.byId[fromTask] : undefined;
  const [f, setF] = useState(() => ({
    date: r ? r.date : src?.endD ? isoDate(src.endD) : isoDate(todayD()),
    title: r ? r.title : src ? `Compte rendu — ${src.epic}` : '',
    participants: r ? [...r.participants] : src ? [...src.assignees] : [...filter.people],
    tasks: r ? r.tasks.join(', ') : src ? [...src.deps, src.id].join(', ') : '',
    content: r ? r.content.join('\n') : '',
  }));
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);

  async function save(){
    setBusy(true); setErr('');
    const res = await saveReport({ id: r?.id || '', date: f.date, title: f.title, participants: f.participants,
      tasks: f.tasks.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean),
      content: f.content.split('\n').map(s => s.trim().replace(/^[-•*]\s*/, '')).filter(Boolean) }, r ? r.id : null);
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    await mutate(async () => res, 'Compte rendu enregistré.');
    onClose();
  }
  async function remove(){
    if (!r || !confirm(`Supprimer le compte rendu ${r.id} ?`)) return;
    if (await mutate(() => deleteReport(r.id), `Compte rendu ${r.id} supprimé.`)) onClose();
  }

  return <Modal title={r ? `Modifier le compte rendu ${r.id}` : 'Nouveau compte rendu'} onClose={onClose} foot={<>
    {r && <button className="ghbtn warn" onClick={remove}>Supprimer</button>}
    <span className="merr">{err}</span>
    <button className="ghbtn" onClick={onClose}>Annuler</button>
    <button className="ghbtn primary" onClick={save} disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
  </>}>
    <label className="fl" htmlFor="r-date">Date *</label><input type="date" id="r-date" style={{ width: 'auto' }} value={f.date} onChange={e => setF({ ...f, date: e.target.value })} />
    <label className="fl" htmlFor="r-name">Titre *</label><input type="text" id="r-name" autoFocus placeholder="ex. Atelier charte cybersécurité 1/2" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
    <label className="fl">Participants</label><PeopleChecks value={f.participants} onChange={v => setF({ ...f, participants: v })} />
    <label className="fl" htmlFor="r-tasks">Actions liées</label><input type="text" id="r-tasks" placeholder="Identifiants séparés par des virgules, ex. SEC-02.5, SEC-02.6" value={f.tasks} onChange={e => setF({ ...f, tasks: e.target.value })} />
    <label className="fl" htmlFor="r-content">Contenu</label>
    <textarea id="r-content" style={{ minHeight: 170 }} placeholder="Un point par ligne. Préfixes mis en gras : « Décision : », « Action : », « Point ouvert : », « Prochaine étape : »" value={f.content} onChange={e => setF({ ...f, content: e.target.value })} />
  </Modal>;
}
