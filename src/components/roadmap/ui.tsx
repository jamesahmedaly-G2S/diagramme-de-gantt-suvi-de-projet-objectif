'use client';
import { createContext, useContext, type ReactNode, type MouseEvent } from 'react';
import type { ActionResult, ProjectData, Status } from '@/lib/types';
import { conflicts, countSt, fmtShort, initials, pctDone, STATUS_LABEL, dayIndex, type Derived, type DTask, type Filter } from './model';

// ───────────── Contexte partagé par toutes les vues ─────────────
export interface AppCtx {
  data: ProjectData;
  d: Derived;
  filter: Filter;
  togglePerson: (p: string) => void;
  mutate: (fn: () => Promise<ActionResult>, okMsg?: string) => Promise<boolean>;
  openTask: (id: string | null) => void;
  tip: (e: MouseEvent, node: ReactNode) => void;
  hideTip: () => void;
}
export const Ctx = createContext<AppCtx | null>(null);
export function useApp(){ const c = useContext(Ctx); if (!c) throw new Error('Ctx'); return c; }

// ───────────── Petits composants ─────────────
export function StatusIcon({ status, className }: { status: Status; className?: string }){
  if (status === 'done') return <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" style={{ color: '#8250df' }}><circle cx="8" cy="8" r="6.3" /><path d="M6 8l1.5 1.5L10.5 6" strokeWidth="1.6" /></svg>;
  if (status === 'in_progress') return <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" style={{ color: '#9a6700' }}><circle cx="8" cy="8" r="6.3" /><path d="M8 1.7a6.3 6.3 0 0 1 0 12.6z" fill="currentColor" stroke="none" /></svg>;
  return <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" style={{ color: 'var(--green)' }}><circle cx="8" cy="8" r="6.3" /><circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none" /></svg>;
}

export function Avatar({ p }: { p: string }){
  const { d } = useApp();
  return <span className="avatar" style={{ background: d.personColor[p] || '#64748b' }} title={p}>{initials(p)}</span>;
}
export function Avatars({ list }: { list: string[] }){
  if (!list.length) return null;
  return <span className="avatars">{list.map(p => <Avatar key={p} p={p} />)}</span>;
}

// Barre empilée Fait / En cours / À faire (à faire = fond neutre)
export function ProgressBar({ list, label }: { list: { status: Status }[]; label?: string }){
  const { tip, hideTip } = useApp();
  const n = list.length;
  if (!n) return <div className="pbar empty" />;
  const c = countSt(list as never);
  const text = `${label ? label + ' : ' : ''}${c.done} fait(s) · ${c.in_progress} en cours · ${c.todo} à faire (${pctDone(list as never)} % fait)`;
  return (
    <div className="pbar" role="img" aria-label={text} onMouseMove={e => { e.stopPropagation(); tip(e, <div className="t-row">{text}</div>); }} onMouseLeave={hideTip}>
      {c.done > 0 && <span className="s-done" style={{ flex: c.done }} />}
      {c.in_progress > 0 && <span className="s-prog" style={{ flex: c.in_progress }} />}
      {c.todo > 0 && <span className="s-todo" style={{ flex: c.todo }} />}
    </div>
  );
}
export const StLegend = () => <span className="stlegend"><span><i className="s-done" />Fait</span><span><i className="s-prog" />En cours</span><span><i className="s-todo" />À faire</span></span>;

export function Kpi({ label, value, sub, alert }: { label: string; value: ReactNode; sub?: ReactNode; alert?: boolean }){
  return <div className={`kpi${alert ? ' alert' : ''}`}><span className="kl">{label}</span><span className="kv">{value}</span>{sub != null && <span className="ks">{sub}</span>}</div>;
}

// Contenu de l'infobulle d'une tâche
export function TaskTip({ t }: { t: DTask }){
  const { data } = useApp();
  const meta = [t.priority && `Priorité : ${t.priority}`, t.phase && `Phase : ${t.phase}`, t.flux && t.flux !== '—' && `Flux : ${t.flux}`].filter(Boolean);
  return <>
    <div className="t-title">[{t.id}] {t.title}{t.issueNum ? ' #' + t.issueNum : ''}</div>
    <div className="t-row"><b>Statut :</b> {STATUS_LABEL[t.status]}{t.updatedBy ? <> · <i>modifié par {t.updatedBy}</i></> : null}</div>
    {t.segs.length ? t.segs.map((s, i) => <div className="t-row" key={i}>{fmtShort(s.s)} → {fmtShort(s.e)} ({dayIndex(s.e, s.s) + 1} j)</div>) : <div className="t-row">Non planifié</div>}
    {t.assignees.length > 0 && <div className="t-row"><b>Participants :</b> {t.assignees.join(', ')}</div>}
    {meta.length > 0 && <div className="t-row">{meta.join(' · ')}</div>}
    {t.theme && <div className="t-row"><b>Thème :</b> {t.theme}{t.subtheme ? ' › ' + t.subtheme : ''}</div>}
    <div className="t-row"><b>Étape :</b> {t.epic}</div>
    {t.notes.length > 0 && <ul className="t-notes">{t.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
    {t.deps.length > 0 && <div className="t-row t-deps"><b>Dépend de :</b> {t.deps.join(', ')}</div>}
    {t.blocks.length > 0 && <div className="t-row t-blocks"><b>Bloque :</b> {t.blocks.join(', ')}</div>}
    {conflicts(data, t).map((c, i) => <div className="t-row t-warn" key={i}>⚠ {c}</div>)}
  </>;
}
// Propriétés à poser sur un élément pour afficher l'infobulle d'une tâche
export function useTaskTip(){
  const { tip, hideTip } = useApp();
  return (t: DTask) => ({ onMouseMove: (e: MouseEvent) => tip(e, <TaskTip t={t} />), onMouseLeave: hideTip });
}
