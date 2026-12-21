'use client';
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { setTaskSegments } from '@/app/actions';
import type { Segment } from '@/lib/types';
import { addDays, dayIndex, DAYS_FR, fmtShort, hatch, hexA, isoDate, MONTHS_FR, peopleOffOn, periodText, plural, stats, subOf, teamOffReason, themeColor, themeOf, todayD, taskMatches, type DTask } from './model';
import { Avatar, Avatars, StatusIcon, useApp, useTaskTip } from './ui';

export type GanttView = 'detail' | 'theme' | 'macro';
interface Props {
  view: GanttView; setView: (v: GanttView) => void; colWidth: number; byPerson: boolean;
  collapsed: Set<string>; setCollapsed: (s: Set<string>) => void; groupKeys: React.MutableRefObject<string[]>;
  search: string; setSearch: (q: string) => void; macroSearch: string; setMacroSearch: (q: string) => void;
}
type Drag = { el: HTMLDivElement; id: string; k: number; mode: 'm' | 'l' | 'r'; x0: number; s0: number; e0: number; s: number; en: number; moved: boolean };

export function Gantt(p: Props){
  const { data, d, filter, mutate, openTask, tip, hideTip } = useApp();
  const taskTip = useTaskTip();
  const scrollRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [pending, setPending] = useState<{ id: string; k: number; s: number; en: number } | null>(null);
  const [hl, setHl] = useState<{ self: string; deps: Set<string>; blocks: Set<string> } | null>(null);
  const cw = p.colWidth, lblw = p.view === 'theme' ? 460 : 330, totalWidth = d.totalDays * cw;
  const ti = dayIndex(todayD(), d.globalStart);

  // Au premier affichage : se placer sur aujourd'hui
  useEffect(() => { if (scrollRef.current && ti >= 0) scrollRef.current.scrollLeft = Math.max(0, ti * cw - 150); /* eslint-disable-next-line */ }, []);

  // En-tête des jours et fond de la frise (week-ends, jours off, absences des personnes filtrées)
  const days = useMemo(() => Array.from({ length: d.totalDays }, (_, i) => {
    const day = addDays(d.globalStart, i), iso = isoDate(day), reason = teamOffReason(data, day);
    const off = peopleOffOn(data, d.participants, iso).filter(x => !filter.people.size || filter.people.has(x));
    const bg = !reason && off.length ? hatch(off.length === 1 ? d.personColor[off[0]] : '#cf222e') : undefined;
    const title = `${DAYS_FR[day.getDay()]} ${fmtShort(day)}${[reason, off.length ? 'Absent(s) : ' + off.join(', ') : ''].filter(Boolean).map(x => ' · ' + x).join('')}`;
    return { i, day, reason, bg, title };
  }), [data, d, filter.people]);

  const head = (label: string) => (
    <div className="grow head" key="head">
      <div className="numcol" />
      <div className="lbl-col lbl" style={{ fontWeight: 600 }}>{label}</div>
      <div className="tl-col" style={{ display: 'flex', width: totalWidth }}>
        {days.map(x => <div key={x.i} className={`day${x.reason ? ' off' : ''}${x.i === ti ? ' today-col' : ''}`} style={{ width: cw, background: x.bg }} title={x.title}>
          {(x.i === 0 || x.day.getDate() === 1) && <span className="mo">{MONTHS_FR[x.day.getMonth()]}</span>}
          {cw >= 18 && <span className="dn">{x.day.getDate()}</span>}
        </div>)}
      </div>
    </div>
  );
  const bglayer = (
    <div className="bglayer" style={{ left: 34 + lblw, width: totalWidth }}>
      {days.map(x => <div key={x.i} className={`day${x.reason ? ' off' : ''}`} style={{ width: cw, background: x.bg }} />)}
      {ti >= 0 && ti < d.totalDays && <div className="today-line" style={{ left: ti * cw }} />}
    </div>
  );

  // ── Glisser-déposer : centre = déplacer, bords = changer début / fin
  function onDown(e: PointerEvent<HTMLDivElement>, t: DTask, k: number){
    if (e.button !== 0) return;
    const el = e.currentTarget, cls = (e.target as HTMLElement).classList;
    const seg = t.segs[k], s0 = dayIndex(seg.s, d.globalStart), e0 = dayIndex(seg.e, d.globalStart);
    drag.current = { el, id: t.id, k, mode: cls.contains('h-l') ? 'l' : cls.contains('h-r') ? 'r' : 'm', x0: e.clientX, s0, e0, s: s0, en: e0, moved: false };
    el.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function onMove(e: PointerEvent<HTMLDivElement>){
    const g = drag.current;
    if (!g) return;
    const dx = e.clientX - g.x0;
    if (!g.moved && Math.abs(dx) < 4) return;
    g.moved = true;
    const dd = Math.round(dx / cw);
    let s = g.s0, en = g.e0;
    if (g.mode === 'm'){ s += dd; en += dd; } else if (g.mode === 'l') s = Math.min(g.s0 + dd, en); else en = Math.max(g.e0 + dd, s);
    g.s = s; g.en = en;
    g.el.classList.add('dragging');
    g.el.style.left = (s * cw + 2) + 'px';
    g.el.style.width = Math.max((en - s + 1) * cw - 4, 18) + 'px';
    const sd = addDays(d.globalStart, s), ed = addDays(d.globalStart, en);
    tip(e, <><div className="t-title">[{g.id}] {g.mode === 'm' ? 'Déplacer' : 'Changer la durée'}</div><div className="t-row">{DAYS_FR[sd.getDay()]} {fmtShort(sd)} → {DAYS_FR[ed.getDay()]} {fmtShort(ed)} ({en - s + 1} j)</div></>);
  }
  async function onUp(){
    const g = drag.current;
    if (!g) return;
    drag.current = null;
    hideTip();
    g.el.classList.remove('dragging');
    if (!g.moved){ select(g.id); return; }
    if (g.s === g.s0 && g.en === g.e0) return;
    const t = d.byId[g.id];
    const segments = t.segments.map((x, i): Segment => i === g.k ? [isoDate(addDays(d.globalStart, g.s)), isoDate(addDays(d.globalStart, g.en))] : x);
    setPending({ id: g.id, k: g.k, s: g.s, en: g.en });   // garder la barre à sa nouvelle place pendant l'enregistrement
    await mutate(() => setTaskSegments(g.id, segments));
    setPending(null);
  }
  function select(id: string){
    if (hl && hl.self === id) setHl(null);
    else { const t = d.byId[id]; setHl({ self: id, deps: new Set(t.deps), blocks: new Set(t.blocks) }); }
  }
  const hlClass = (id: string) => !hl ? '' : hl.self === id ? ' highlight-self' : hl.deps.has(id) ? ' highlight-dep' : hl.blocks.has(id) ? ' highlight-block' : '';

  function taskRow(t: DTask, opt: { indent?: number; names?: boolean; key?: string } = {}){
    return (
      <div className="grow" key={opt.key || t.id}>
        <div className="numcol">{t.row}</div>
        <div className="lbl-col lbl" style={opt.indent ? { paddingLeft: opt.indent } : undefined} {...taskTip(t)} onClick={() => select(t.id)} onDoubleClick={() => openTask(t.id)}>
          <StatusIcon status={t.status} className="icon" />
          <span className="lbl-text">[{t.id}] {t.title}</span>
          {opt.names && t.assignees.length > 0 && <span className="names">{t.assignees.join(', ')}</span>}
          <Avatars list={t.assignees} />
          {t.issueNum && <span className="issuenum">#{t.issueNum}</span>}
          <button className="editbtn" title="Modifier la tâche" onClick={e => { e.stopPropagation(); openTask(t.id); }}>✎</button>
        </div>
        <div className="tl-col barrow" style={{ width: totalWidth, display: 'flex' }}>
          {t.segs.length ? t.segs.map((seg, k) => {
            const pend = pending && pending.id === t.id && pending.k === k ? pending : null;
            const s = pend ? pend.s : dayIndex(seg.s, d.globalStart), en = pend ? pend.en : dayIndex(seg.e, d.globalStart);
            const label = t.special === 'doc' ? '📄' : t.special === 'test' ? '🧪' : `[${t.id}] ${t.title}${t.issueNum ? ' #' + t.issueNum : ''}`;
            return (
              <div key={k} className={`pill${hlClass(t.id)}`} style={{ left: s * cw + 2, width: Math.max((en - s + 1) * cw - 4, 18) }}
                onPointerDown={e => onDown(e, t, k)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }}
                onMouseMove={e => { if (!drag.current) taskTip(t).onMouseMove(e); }} onMouseLeave={() => { if (!drag.current) hideTip(); }}
                onDoubleClick={() => openTask(t.id)}>
                <span className="h h-l" /><StatusIcon status={t.status} /><span className="ptxt">{label}{t.segs.length > 1 ? ` (${k + 1}/${t.segs.length})` : ''}</span><span className="h h-r" />
              </div>
            );
          }) : <span className="unsched">{t.status === 'done' ? 'fait (date non renseignée)' : 'non planifié'}</span>}
        </div>
      </div>
    );
  }

  const groupBar = (st: { startD: Date | null; endD: Date | null }, color: string) => {
    if (!st.startD) return null;
    const a = dayIndex(st.startD, d.globalStart), b = dayIndex(st.endD!, d.globalStart);
    return <div className="group-bar" style={{ left: a * cw + 2, width: Math.max((b - a + 1) * cw - 4, 18), background: color }} />;
  };

  let rows: ReactNode[] = [], footer = '';
  const EMPTY = <div className="empty">Aucune tâche ne correspond à ce filtre.</div>;

  if (p.view === 'detail'){
    const list = d.tasks.filter(t => taskMatches(d, filter, t));
    rows = [head('Titre'), ...list.map(t => taskRow(t))];
    if (!list.length) rows.push(<div key="empty">{EMPTY}</div>);
    footer = `${list.length} / ${d.tasks.length} tickets affichés · glisser une barre pour la déplacer, tirer ses bords pour changer sa durée · ✎ ou double-clic pour modifier une tâche`;
  } else if (p.view === 'macro'){
    const shown = d.themes.map((name, i) => ({ name, i, color: themeColor(d, name), ...stats(d, d.tasks.filter(t => themeOf(t) === name && taskMatches(d, filter, t))) })).filter(s => s.count);
    rows = [head('Thème'), ...shown.map((s, n) => {
      const open = () => { hideTip(); p.setView('theme'); p.setSearch(s.name); p.setMacroSearch(s.name); };
      const tipProps = { onMouseMove: (e: React.MouseEvent) => tip(e, <><div className="t-title">{s.name}</div><div className="t-row">{periodText(s)}</div>
        <div className="t-row"><b>{s.count}</b> action(s){s.who.length ? ' · ' + s.who.join(', ') : ''}</div><div className="t-row" style={{ color: 'var(--text-faint)', marginTop: 2 }}>Cliquer pour voir les sous-thèmes et les actions</div></>), onMouseLeave: hideTip };
      let bar = null;
      if (s.startD){
        const a = dayIndex(s.startD, d.globalStart), b = dayIndex(s.endD!, d.globalStart), w = Math.max((b - a + 1) * cw - 4, 18);
        bar = <div className="macro-pill" style={{ left: a * cw + 2, width: w, background: s.color }} onClick={open} {...tipProps}>{w > s.name.length * 7.5 + 22 && <span className="macro-lbl">{s.name}</span>}</div>;
      }
      return <div className="grow" key={s.name}>
        <div className="numcol">{n + 1}</div>
        <div className="lbl-col lbl" onClick={open} {...tipProps}><span className="macro-swatch" style={{ background: s.color }} /><span className="lbl-text" style={{ fontWeight: 600 }}>{s.name}</span></div>
        <div className="tl-col barrow" style={{ width: totalWidth, display: 'flex' }}>{bar}</div>
      </div>;
    })];
    if (!shown.length) rows.push(<div key="empty">{EMPTY}</div>);
    footer = `${shown.length} / ${d.themes.length} thèmes · ${plural(shown.reduce((a, s) => a + s.count, 0), 'action')}`;
  } else {
    // Vue Thèmes : (personne →) thème → sous-thème → actions
    const list = d.tasks.filter(t => taskMatches(d, filter, t));
    const searching = !!p.search.trim() && p.search !== p.macroSearch;
    const NOBODY = 'Sans responsable';
    const personOf = (t: DTask) => t.assignees.length ? t.assignees.filter(x => !filter.people.size || filter.people.has(x)) : [NOBODY];
    const levels = [...(p.byPerson ? ['person'] : []), 'theme', 'sub'] as const;
    const keysOf: Record<string, (t: DTask) => string[]> = { person: personOf, theme: t => [themeOf(t)], sub: t => [subOf(t)] };
    const keys: string[] = [];
    rows = [head(p.byPerson ? 'Personne / Thème / Sous-thème / Action' : 'Thème / Sous-thème / Action')];
    const collect = (items: DTask[], depth: number, prefix: string) => {
      if (depth === levels.length) return;
      new Set(items.flatMap(t => keysOf[levels[depth]](t))).forEach(k => { keys.push(prefix + '›' + k); collect(items.filter(t => keysOf[levels[depth]](t).includes(k)), depth + 1, prefix + '›' + k); });
    };
    const walk = (items: DTask[], depth: number, prefix: string, color: string, person: string | null) => {
      if (depth === levels.length){ items.forEach(t => rows.push(taskRow(t, { indent: 12 + depth * 16, names: !person || t.assignees.length > 1, key: prefix + '›' + t.id }))); return; }
      const kind = levels[depth], map = new Map<string, DTask[]>();
      if (kind === 'person') d.participants.forEach(x => map.set(x, []));
      items.forEach(t => keysOf[kind](t).forEach(k => { if (!map.has(k)) map.set(k, []); map.get(k)!.push(t); }));
      map.forEach((sub, name) => {
        if (!sub.length) return;
        const key = prefix + '›' + name, st = stats(d, sub), open = searching || !p.collapsed.has(key);
        const col = kind === 'person' ? (d.personColor[name] || '#64748b') : kind === 'theme' ? themeColor(d, name) : color;
        keys.push(key);
        const toggle = () => { const c = new Set(p.collapsed); if (c.has(key)) c.delete(key); else c.add(key); p.setCollapsed(c); };
        rows.push(<div className={`grow group lvl-${kind}${depth === 0 ? ' lvl-top' : ''}`} key={key}>
          <div className="numcol" />
          <div className="lbl-col lbl" role="button" tabIndex={0} aria-expanded={open} style={{ paddingLeft: 6 + depth * 16 }} title={`${name} · ${periodText(st)}`}
            onClick={toggle} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); toggle(); } }}>
            <span className="chev">{open ? '▼' : '▶'}</span>
            {kind === 'person' && d.personColor[name] ? <Avatar p={name} /> : <span className="macro-swatch" style={{ background: kind === 'sub' ? hexA(col, .45) : col }} />}
            <span className="lbl-text">{name}</span>
            {kind !== 'person' && !person && <Avatars list={st.who} />}
            <span className="issuenum">{plural(st.count, 'action')}</span>
          </div>
          <div className="tl-col barrow" style={{ width: totalWidth, display: 'flex' }}>{groupBar(st, kind === 'sub' ? hexA(col, .45) : col)}</div>
        </div>);
        if (open) walk(sub, depth + 1, key, col, kind === 'person' ? name : person); else collect(sub, depth + 1, key);
      });
    };
    walk(list, 0, p.byPerson ? 'P' : 'T', '', null);
    p.groupKeys.current = keys;
    if (!list.length) rows.push(<div key="empty">{EMPTY}</div>);
    footer = `${new Set(list.map(themeOf)).size} thème(s) · ${new Set(list.map(t => themeOf(t) + '›' + subOf(t))).size} sous-thème(s) · ${list.length} / ${d.tasks.length} actions · cliquer sur un thème ou un sous-thème pour le replier${p.byPerson ? ' · une action partagée apparaît chez chaque personne' : ''}`;
  }

  return <>
    <div className="scroll-area" ref={scrollRef} style={{ ['--lblw' as string]: lblw + 'px', ['--colw' as string]: cw + 'px' }}>
      <div className="gwrap">{bglayer}{rows}</div>
    </div>
    <div className="footer">{footer}{filter.people.size ? ` · filtre : ${[...filter.people].join(', ')}` : ''}</div>
  </>;
}

// Bouton « Aujourd'hui » : faire défiler la frise jusqu'au jour courant
export function scrollGanttToToday(colWidth: number, globalStart: Date){
  const el = document.querySelector('.scroll-area');
  const ti = dayIndex(todayD(), globalStart);
  if (el && ti >= 0) el.scrollLeft = Math.max(0, ti * colWidth - 200);
}
