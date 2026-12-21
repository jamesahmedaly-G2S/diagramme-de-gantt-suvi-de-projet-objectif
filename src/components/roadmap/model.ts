// Calculs purs (dates, statistiques, regroupements, export) repris de la roadmap d'origine
import type { ProjectData, Report, Status, Task } from '@/lib/types';

export const MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const DAYS_FR = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
export const STATUS_LABEL: Record<Status, string> = { done: 'Fait', in_progress: 'En cours', todo: 'À faire' };
export const STATUS_ORDER: Status[] = ['todo', 'in_progress', 'done'];
export const PALETTE = ['#64748b', '#7c3aed', '#db2777', '#2563eb', '#059669', '#ea580c', '#ca8a04', '#0d9488', '#dc2626', '#16a34a', '#94a3b8', '#0891b2', '#9333ea', '#b45309'];
export const PEOPLE_COLORS = ['#2563eb', '#db2777', '#059669', '#ea580c', '#7c3aed', '#0891b2', '#ca8a04', '#dc2626', '#0d9488', '#9333ea', '#b45309', '#16a34a'];
export const SPECIAL_COLORS: Record<string, string> = { doc: '#475569', test: '#0891b2' };

export function parseDate(s: string){ const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function isoDate(d: Date){ return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function addDays(d: Date, n: number){ const nd = new Date(d); nd.setDate(nd.getDate() + n); return nd; }
export function fmtShort(d: Date){ return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; }
export const fmtIso = (s: string) => fmtShort(parseDate(s));
export const fmtDM = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
export const dayLabel = (d: Date) => `${DAYS_FR[d.getDay()]} ${fmtDM(d)}`;
export function dayIndex(d: Date, from: Date){ return Math.round((+d - +from) / 86400000); }
export function todayD(){ const t = new Date(); t.setHours(0, 0, 0, 0); return t; }
export function hexA(hex: string, a: number){ const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }
export function initials(name: string){ const p = String(name).trim().split(/[\s\-_.]+/).filter(Boolean); return ((p[0] || '?')[0] + (p[1] ? p[1][0] : (p[0] || '')[1] || '')).toUpperCase(); }
export const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
export const hatch = (color: string) => `repeating-linear-gradient(45deg, transparent 0 3px, ${hexA(color, .28)} 3px 6px)`;

export interface Seg { s: Date; e: Date }
export interface DTask extends Task { row: number; segs: Seg[]; startD: Date | null; endD: Date | null; blocks: string[] }
export interface Stage { epic: string; color: string; special?: string; count: number; startD: Date | null; endD: Date | null }
export interface Derived {
  tasks: DTask[]; byId: Record<string, DTask>; participants: string[]; personColor: Record<string, string>;
  globalStart: Date; totalDays: number; stages: Stage[]; themes: string[]; minD: Date | null; maxD: Date | null;
}

export const themeOf = (t: Task) => t.theme || t.epic;
export const subOf = (t: Task) => t.subtheme || t.epic;

export function derive(data: ProjectData): Derived {
  const tasks: DTask[] = data.tasks.map((t, i) => {
    const segs = t.segments.map(([s, e]) => ({ s: parseDate(s), e: parseDate(e) }));
    return { ...t, row: i + 1, segs, blocks: [],
      startD: segs.length ? new Date(Math.min(...segs.map(x => +x.s))) : null,
      endD: segs.length ? new Date(Math.max(...segs.map(x => +x.e))) : null };
  });
  const byId: Record<string, DTask> = {};
  tasks.forEach(t => { byId[t.id] = t; });
  tasks.forEach(t => { t.blocks = tasks.filter(o => o.deps.includes(t.id)).map(o => o.id); });

  const starts = tasks.filter(t => t.startD).map(t => +t.startD!), ends = tasks.filter(t => t.endD).map(t => +t.endD!);
  const minD = starts.length ? new Date(Math.min(...starts)) : null, maxD = ends.length ? new Date(Math.max(...ends)) : null;
  const td = todayD();
  const lo = minD || td, hi = maxD || addDays(td, 14);
  // La frise inclut aujourd'hui si on est à moins d'un mois du projet
  const viewMin = (td < lo && dayIndex(lo, td) <= 31) ? td : lo;
  const viewMax = (td > hi && dayIndex(td, hi) <= 31) ? td : hi;
  const globalStart = addDays(viewMin, -2);
  const totalDays = dayIndex(addDays(viewMax, 3), globalStart) + 1;

  const participants: string[] = [];
  const addP = (p: string) => { if (p && !participants.includes(p)) participants.push(p); };
  data.participants.forEach(p => addP(p.name));
  tasks.forEach(t => t.assignees.forEach(addP));
  const personColor: Record<string, string> = {};
  participants.forEach((p, i) => { personColor[p] = PEOPLE_COLORS[i % PEOPLE_COLORS.length]; });

  const epicOrder: string[] = [], epicSpecial: Record<string, string> = {};
  data.stages.forEach(e => { if (!epicOrder.includes(e)) epicOrder.push(e); });
  tasks.forEach(t => { if (!epicOrder.includes(t.epic)) epicOrder.push(t.epic); if (t.special) epicSpecial[t.epic] = t.special; });
  epicOrder.sort((a, b) => (epicSpecial[a] ? 1 : 0) - (epicSpecial[b] ? 1 : 0));
  let pi = 0;
  const stages = epicOrder.map(epic => {
    const et = tasks.filter(t => t.epic === epic);
    const s = et.filter(t => t.startD).map(t => +t.startD!), e = et.filter(t => t.endD).map(t => +t.endD!);
    return { epic, color: SPECIAL_COLORS[epicSpecial[epic]] || PALETTE[pi++ % PALETTE.length], special: epicSpecial[epic], count: et.length,
      startD: s.length ? new Date(Math.min(...s)) : null, endD: e.length ? new Date(Math.max(...e)) : null };
  }).filter(s => s.count > 0);
  const themes = [...new Set(tasks.map(themeOf))];
  return { tasks, byId, participants, personColor, globalStart, totalDays, stages, themes, minD, maxD };
}

export const themeColor = (d: Derived, th: string) => PALETTE[(d.themes.indexOf(th) + 1) % PALETTE.length];

// ── Calendrier
export const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;
export function teamOffReason(data: ProjectData, d: Date){
  if (data.offDays.includes(isoDate(d))) return 'Équipe off';
  if (data.weekendsOff && isWeekend(d)) return 'Week-end';
  return '';
}
export const peopleOffOn = (data: ProjectData, participants: string[], iso: string) => participants.filter(p => (data.personOffDays[p] || []).includes(iso));

export function conflicts(data: ProjectData, t: DTask){
  const out: string[] = [];
  t.segs.forEach(seg => {
    for (let d = new Date(seg.s); d <= seg.e; d = addDays(d, 1)){
      const iso = isoDate(d), reason = teamOffReason(data, d);
      if (reason && !(reason === 'Week-end' && +d !== +seg.s && +d !== +seg.e)) out.push(`${DAYS_FR[d.getDay()]} ${fmtShort(d)} : ${reason.toLowerCase()}`);
      t.assignees.forEach(p => { if ((data.personOffDays[p] || []).includes(iso)) out.push(`${p} absent le ${fmtShort(d)}`); });
    }
  });
  return out;
}

// ── Filtre (participants + recherche)
export interface Filter { q: string; people: Set<string> }
export function taskMatches(d: Derived, f: Filter, t: Task, anyone = false){
  if (!anyone && f.people.size && !t.assignees.some(p => f.people.has(p))) return false;
  const q = f.q.trim().toLowerCase();
  if (!q) return true;
  // Nom exact d'un thème ou d'une étape : uniquement ses tâches
  if (d.themes.some(x => x.toLowerCase() === q)) return themeOf(t).toLowerCase() === q;
  if (d.stages.some(s => s.epic.toLowerCase() === q)) return t.epic.toLowerCase() === q;
  return `${t.id} ${t.title} ${t.issueNum || ''} ${t.epic} ${t.theme || ''} ${t.subtheme || ''} ${t.assignees.join(' ')}`.toLowerCase().includes(q);
}

// ── Statistiques
export function stats(d: Derived, list: DTask[]){
  const s = list.filter(t => t.startD).map(t => +t.startD!), e = list.filter(t => t.endD).map(t => +t.endD!);
  return { count: list.length, who: d.participants.filter(p => list.some(t => t.assignees.includes(p))),
    startD: s.length ? new Date(Math.min(...s)) : null, endD: e.length ? new Date(Math.max(...e)) : null };
}
export function countSt(list: Task[]){ const c = { todo: 0, in_progress: 0, done: 0 }; list.forEach(t => c[t.status]++); return c; }
export const pctDone = (list: Task[]) => list.length ? Math.round(countSt(list).done * 100 / list.length) : 0;
export const isLate = (t: DTask) => t.status !== 'done' && !!t.endD && t.endD < todayD();
export const periodText = (st: { startD: Date | null; endD: Date | null }) => st.startD ? `${fmtShort(st.startD)} → ${fmtShort(st.endD!)}` : 'Non planifié';

// ── Semaine
export function mondayOf(d: Date){ const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - (m.getDay() + 6) % 7); return m; }
export function defaultWeek(){ const td = todayD(), w = td.getDay(); return mondayOf(w === 0 || w === 6 ? addDays(td, 2) : td); }
export const weekDays = (mon: Date) => [0, 1, 2, 3, 4].map(i => addDays(mon, i));
export const activeOn = (t: DTask, d: Date) => t.segs.some(s => s.s <= d && d <= s.e);
export function isoWeek(d: Date){ const t = new Date(d); t.setDate(t.getDate() + 3 - (t.getDay() + 6) % 7); const w1 = new Date(t.getFullYear(), 0, 4); return 1 + Math.round(((+t - +w1) / 86400000 - 3 + (w1.getDay() + 6) % 7) / 7); }

// ── Livrables : lignes « Résultat attendu : … » ou « Livrable : … » du détail des actions
export function deliverables(tasks: DTask[]){
  const out: { task: DTask; text: string }[] = [];
  tasks.forEach(t => t.notes.forEach(n => { const m = /^\s*(résultat attendu|livrable)\s*:\s*(.+)$/i.exec(n); if (m) out.push({ task: t, text: m[2] }); }));
  return out;
}

// ── Export Markdown (même format que la roadmap d'origine, comptes rendus compris)
export function exportMarkdown(data: ProjectData, d: Derived, reports: Report[]){
  const scheduled = d.tasks.filter(t => t.startD).sort((a, b) => (+a.startD! - +b.startD!) || (+a.endD! - +b.endD!) || (a.row - b.row));
  const unscheduled = d.tasks.filter(t => !t.startD);
  const clean = (s: string) => String(s).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
  const L: string[] = [];
  L.push('/roadmap-gantt', '', 'Mets à jour la roadmap avec le skill /roadmap-gantt à partir de l\'export ci-dessous.');
  L.push('Reprends exactement les participants, jours off, grandes étapes, tâches (identifiants, dates, participants, dépendances, statuts) et comptes rendus, puis applique uniquement les modifications demandées.');
  L.push('', '**Modifications demandées :**', '', '- (à compléter)', '', '---', '', '## Projet', '', '- Nom : (sans nom)');
  if (d.minD && d.maxD) L.push(`- Période : ${isoDate(d.minD)} → ${isoDate(d.maxD)}`);
  L.push(`- Exporté le : ${isoDate(todayD())}`, '', '## Participants', '');
  d.participants.length ? d.participants.forEach(p => L.push(`- ${p}`)) : L.push('- (aucun)');
  L.push('', '## Jours off', '', `- Week-ends : ${data.weekendsOff ? 'off' : 'travaillés'}`, `- Toute l'équipe : ${data.offDays.length ? data.offDays.join(', ') : '—'}`);
  d.participants.forEach(p => { const x = data.personOffDays[p] || []; if (x.length) L.push(`- ${p} : ${x.join(', ')}`); });
  L.push('', "## Grandes étapes (ordre d'affichage)", '');
  d.stages.forEach((s, i) => L.push(`${i + 1}. ${s.epic}${s.special ? ` (spécial : ${s.special})` : ''} — ${s.startD ? `${isoDate(s.startD)} → ${isoDate(s.endD!)}` : 'non planifié'} — ${s.count} ticket(s)`));
  L.push('', '## Tâches (ordre chronologique)', '');
  L.push('Format : `- [ID] Titre | Étape : … | Participants : … | Dates : AAAA-MM-JJ → AAAA-MM-JJ (+ segment suivant) | Statut : … | Dépend de : …` (+ champs facultatifs Thème, Sous-thème, Flux, Priorité, Phase, Issue, Spécial ; sous-puces = détail du ticket)', '');
  [...scheduled, ...unscheduled].forEach(t => {
    const parts = [`[${t.id}] ${clean(t.title)}`, `Étape : ${clean(t.epic)}`, `Participants : ${t.assignees.length ? t.assignees.join(', ') : '—'}`,
      `Dates : ${t.segments.length ? t.segments.map(([s, e]) => `${s} → ${e}`).join(' + ') : 'non planifié'}`, `Statut : ${STATUS_LABEL[t.status]}`, `Dépend de : ${t.deps.length ? t.deps.join(', ') : '—'}`];
    if (t.theme) parts.push(`Thème : ${clean(t.theme)}`);
    if (t.subtheme) parts.push(`Sous-thème : ${clean(t.subtheme)}`);
    if (t.flux && t.flux !== '—') parts.push(`Flux : ${clean(t.flux)}`);
    if (t.priority && t.priority !== '—') parts.push(`Priorité : ${clean(t.priority)}`);
    if (t.phase) parts.push(`Phase : ${clean(t.phase)}`);
    if (t.issueNum) parts.push(`Issue : #${t.issueNum}`);
    if (t.special) parts.push(`Spécial : ${t.special}`);
    L.push('- ' + parts.join(' | '));
    t.notes.forEach(n => L.push(`  - ${clean(n)}`));
  });
  L.push('', '## Comptes rendus', '');
  if (!reports.length) L.push('- (aucun)');
  else {
    L.push('Format : `- [ID] Titre | Date : AAAA-MM-JJ | Participants : … | Actions liées : …` (sous-puces = contenu)', '');
    [...reports].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)).forEach(r => {
      L.push(`- [${r.id}] ${clean(r.title)} | Date : ${r.date} | Participants : ${r.participants.length ? r.participants.join(', ') : '—'} | Actions liées : ${r.tasks.length ? r.tasks.join(', ') : '—'}`);
      r.content.forEach(c => L.push(`  - ${clean(c)}`));
    });
  }
  L.push('');
  return L.join('\n');
}
