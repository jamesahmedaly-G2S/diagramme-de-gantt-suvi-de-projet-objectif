'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { addOffDays, refreshData, removeOffDay, setWeekendsOff } from '@/app/actions';
import { authClient } from '@/lib/auth-client';
import type { ActionResult, Me, ProjectData } from '@/lib/types';
import { DAYS_FR, defaultWeek, derive, exportMarkdown, fmtIso, fmtShort, hatch, isoDate, parseDate, todayD, type Filter } from './model';
import { Avatar, Ctx, useApp, type AppCtx } from './ui';
import { Gantt, scrollGanttToToday, type GanttView } from './Gantt';
import { Dashboard } from './Dashboard';
import { Week } from './Week';
import { Reports } from './Reports';
import { ReportEditor, TaskEditor } from './Editors';

type Tab = 'gantt' | 'dashboard' | 'week' | 'reports';
const TABS: Tab[] = ['gantt', 'dashboard', 'week', 'reports'];

export function RoadmapApp({ initial, me }: { initial: ProjectData; me: Me }){
  const [data, setData] = useState(initial);
  const d = useMemo(() => derive(data), [data]);
  const [tab, setTabState] = useState<Tab>('gantt');
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState<Set<string>>(new Set());
  const [view, setView] = useState<GanttView>('detail');
  const [colWidth, setColWidth] = useState(24);
  const [byPerson, setByPerson] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [macroSearch, setMacroSearch] = useState('');
  const groupKeys = useRef<string[]>([]);
  const [weekStart, setWeekStart] = useState(defaultWeek);
  const [taskEd, setTaskEd] = useState<{ id: string | null } | null>(null);
  const [reportEd, setReportEd] = useState<{ id: string | null; fromTask?: string } | null>(null);
  const [offOpen, setOffOpen] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [tipState, setTipState] = useState<{ x: number; y: number; node: ReactNode } | null>(null);

  // Onglet mémorisé dans l'adresse (#semaine…), pour pouvoir partager un lien
  useEffect(() => { const h = location.hash.slice(1) as Tab; if (TABS.includes(h)) setTabState(h); }, []);
  const setTab = (t: Tab) => { setTabState(t); setTipState(null); history.replaceState(null, '', '#' + t); };

  const filter: Filter = useMemo(() => ({ q: search, people }), [search, people]);
  const mutate = useCallback(async (fn: () => Promise<ActionResult>, okMsg?: string) => {
    const res = await fn();
    if (res.ok){ setData(res.data); if (okMsg) setMsg({ kind: 'ok', text: okMsg }); return true; }
    setMsg({ kind: 'err', text: res.error });
    return false;
  }, []);

  // Voir les modifications des collègues : au retour sur l'onglet du navigateur et toutes les 60 s
  const editing = !!taskEd || !!reportEd;
  useEffect(() => {
    const pull = async () => { if (editing || document.hidden) return; const r = await refreshData(); if (r.ok) setData(r.data); };
    const id = setInterval(pull, 60_000);
    window.addEventListener('focus', pull);
    return () => { clearInterval(id); window.removeEventListener('focus', pull); };
  }, [editing]);
  useEffect(() => { if (msg?.kind === 'ok'){ const id = setTimeout(() => setMsg(null), 4000); return () => clearTimeout(id); } }, [msg]);

  const togglePerson = (p: string) => setPeople(s => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n; });
  const tip = useCallback((e: MouseEvent, node: ReactNode) => setTipState({ x: Math.min(e.clientX + 14, window.innerWidth - 360), y: Math.min(e.clientY + 14, window.innerHeight - 170), node }), []);
  const hideTip = useCallback(() => setTipState(null), []);
  const ctx: AppCtx = { data, d, filter, togglePerson, mutate, openTask: id => { hideTip(); setTaskEd({ id }); }, tip, hideTip };

  const changeView = (v: GanttView) => {
    setView(v);
    if (v === 'macro'){ if (macroSearch && search === macroSearch) setSearch(''); setMacroSearch(''); }
  };
  const openTheme = (th: string) => { changeView('theme'); setSearch(th); setMacroSearch(th); setTab('gantt'); };

  function doExport(){
    const md = exportMarkdown(data, d, data.reports);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    a.download = `roadmap-${isoDate(todayD())}.md`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const done = data.tasks.filter(t => t.status === 'done').length;
  const days = weekDayCount(d);
  const lastReport = [...data.reports].sort((a, b) => b.date.localeCompare(a.date))[0]?.date;

  return <Ctx.Provider value={ctx}>
    <div className="topbar">
      <div>
        <h1>Suivi de projet</h1>
        <p className="sub">{data.tasks.length} tickets · {done} fait(s) · {d.participants.length} participant(s){d.minD ? ` · ${fmtShort(d.minD)} → ${fmtShort(d.maxD!)}` : ''}</p>
      </div>
      <div className="spacer" />
      {tab === 'gantt' && <>
        <div className="viewtoggle">
          {(['detail', 'theme', 'macro'] as GanttView[]).map(v => <button key={v} className={`ghbtn seg${view === v ? ' active' : ''}`} onClick={() => changeView(v)}>{v === 'detail' ? 'Détail' : v === 'theme' ? 'Thèmes' : 'Macro'}</button>)}
        </div>
        <button className="ghbtn" title="Dézoomer" onClick={() => setColWidth(w => Math.max(10, w - 6))}>−</button>
        <button className="ghbtn" title="Zoomer" onClick={() => setColWidth(w => Math.min(56, w + 6))}>+</button>
        <button className="ghbtn" onClick={() => scrollGanttToToday(colWidth, d.globalStart)}>Aujourd&apos;hui</button>
      </>}
      <button className="ghbtn primary" onClick={() => setTaskEd({ id: null })}>+ Tâche</button>
      <button className={`ghbtn${offOpen ? ' on' : ''}`} onClick={() => setOffOpen(o => !o)}>Jours off</button>
      <button className="ghbtn" title="Exporter la roadmap en Markdown" onClick={doExport}>Exporter MD</button>
      <input className="search" type="text" placeholder="Rechercher..." value={search} onChange={e => setSearch(e.target.value)} />
      <div className="userbox">
        <span>{me.name}</span>
        {me.role === 'admin' && <a href="/admin">Administration</a>}
        <a href="/securite">Mon compte</a>
        <a href="#" onClick={async e => { e.preventDefault(); await authClient.signOut(); location.href = '/connexion'; }}>Déconnexion</a>
      </div>
    </div>

    <nav className="tabs" role="tablist" aria-label="Vues du projet">
      {TABS.map(t => <button key={t} className={`tab${tab === t ? ' active' : ''}`} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
        {t === 'gantt' ? 'Planning' : t === 'dashboard' ? 'Tableau de bord' : t === 'week' ? <>Semaine <span className="tcnt" title="Actions restant à faire cette semaine">{days || ''}</span></> : <>Comptes rendus &amp; livrables <span className="tcnt">{data.reports.length || ''}</span></>}
      </button>)}
    </nav>

    <div className="subbar">
      <div className="people">
        {d.participants.length ? <>
          <span className="plabel">Participants :</span>
          <span className={`chip all${people.size ? '' : ' active'}`} onClick={() => setPeople(new Set())}>Tous</span>
          {d.participants.map(p => <span key={p} className={`chip${people.has(p) ? ' active' : ''}`} onClick={() => togglePerson(p)}>
            <Avatar p={p} />{p} <span className="cnt">{data.tasks.filter(t => t.assignees.includes(p)).length}</span>
          </span>)}
        </> : <span className="plabel">Aucun participant : un administrateur peut en ajouter.</span>}
      </div>
      {tab === 'gantt' && view === 'theme' && <div className="themetools">
        <button className={`ghbtn${byPerson ? ' on' : ''}`} aria-pressed={byPerson} onClick={() => setByPerson(b => !b)}>Grouper par personne</button>
        <button className="ghbtn" onClick={() => setCollapsed(new Set(groupKeys.current))}>Tout replier</button>
        <button className="ghbtn" onClick={() => setCollapsed(new Set())}>Tout déplier</button>
      </div>}
      <div className="spacer" />
      {tab === 'gantt' && <div className="legend">
        {data.weekendsOff && <span><span className="sw" style={{ background: 'var(--off-bg)' }} />Week-end</span>}
        {data.offDays.length > 0 && <span><span className="sw" style={{ background: 'var(--off-bg)' }} />Équipe off</span>}
        {d.participants.filter(p => (data.personOffDays[p] || []).length && (!people.size || people.has(p))).map(p => <span key={p}><span className="sw" style={{ background: hatch(d.personColor[p]) }} />Absence {p}</span>)}
        <span><span className="sw today" />Aujourd&apos;hui</span>
      </div>}
    </div>

    {offOpen && <OffPanel />}
    {msg && <div className={`banner ${msg.kind}`} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}<button aria-label="Fermer" onClick={() => setMsg(null)}>×</button></div>}

    {tab === 'gantt' && <Gantt view={view} setView={changeView} colWidth={colWidth} byPerson={byPerson} collapsed={collapsed} setCollapsed={setCollapsed}
      groupKeys={groupKeys} search={search} setSearch={setSearch} macroSearch={macroSearch} setMacroSearch={setMacroSearch} />}
    {tab === 'dashboard' && <Dashboard reportsCount={data.reports.length} lastReport={lastReport} openTheme={openTheme} />}
    {tab === 'week' && <Week weekStart={weekStart} setWeekStart={setWeekStart} />}
    {tab === 'reports' && <Reports openReport={(id, fromTask) => setReportEd({ id, fromTask })} />}

    {tipState && <div className="tooltip" style={{ display: 'block', left: tipState.x, top: tipState.y }}>{tipState.node}</div>}
    {taskEd && <TaskEditor id={taskEd.id} defaultEpic={d.stages.some(s => s.epic === search.trim()) ? search.trim() : undefined} onClose={() => setTaskEd(null)} />}
    {reportEd && <ReportEditor id={reportEd.id} fromTask={reportEd.fromTask} onClose={() => setReportEd(null)} />}
  </Ctx.Provider>;
}

// Actions restant à faire cette semaine (pastille de l'onglet « Semaine »)
function weekDayCount(d: ReturnType<typeof derive>){
  const mon = defaultWeek(), fri = new Date(mon); fri.setDate(fri.getDate() + 4);
  return d.tasks.filter(t => t.status !== 'done' && t.segs.some(s => s.s <= fri && s.e >= mon)).length;
}

// ───────────── Panneau « Jours off » ─────────────
function OffPanel(){
  const { data, d, mutate } = useApp();
  const [who, setWho] = useState(''), [from, setFrom] = useState(''), [to, setTo] = useState('');
  const tag = (p: string, iso: string) => <span className="offtag" key={p + iso}>{DAYS_FR[parseDate(iso).getDay()]} {fmtIso(iso)}
    <button title="Retirer" onClick={() => mutate(() => removeOffDay(p || null, iso))}>×</button></span>;
  return <div className="offpanel">
    <div className="row">
      <select value={who} onChange={e => setWho(e.target.value)}><option value="">Toute l&apos;équipe</option>{d.participants.map(p => <option key={p} value={p}>{p}</option>)}</select>
      <span>du</span><input type="date" value={from} onChange={e => setFrom(e.target.value)} />
      <span>au</span><input type="date" value={to} onChange={e => setTo(e.target.value)} />
      <button className="ghbtn primary" disabled={!from} onClick={async () => { if (await mutate(() => addOffDays(who || null, from, to || from))){ setFrom(''); setTo(''); } }}>Ajouter</button>
      <label className="hint"><input type="checkbox" checked={data.weekendsOff} onChange={e => mutate(() => setWeekendsOff(e.target.checked))} /> Week-ends off (toute l&apos;équipe)</label>
      <span className="hint">« au » est facultatif (un seul jour).</span>
    </div>
    <div>
      <div className="grp"><b>Toute l&apos;équipe</b>{data.offDays.length ? data.offDays.map(iso => tag('', iso)) : <span className="hint">aucun jour (hors week-ends)</span>}</div>
      {d.participants.map(p => <div className="grp" key={p}><b><Avatar p={p} /> {p}</b>{(data.personOffDays[p] || []).length ? data.personOffDays[p].map(iso => tag(p, iso)) : <span className="hint">aucun</span>}</div>)}
    </div>
  </div>;
}
