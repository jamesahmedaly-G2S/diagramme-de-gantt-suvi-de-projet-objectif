'use client';
import { activeOn, addDays, countSt, dayLabel, defaultWeek, deliverables, fmtDM, fmtIso, fmtShort, isLate, isoDate, parseDate, pctDone, stats, taskMatches, themeColor, themeOf, todayD, weekDays, type DTask } from './model';
import { Avatar, Avatars, Kpi, ProgressBar, StatusIcon, StLegend, useApp, useTaskTip } from './ui';

export function TaskLines({ list, empty, right, max = 10 }: { list: DTask[]; empty: string; right: (t: DTask) => React.ReactNode; max?: number }){
  const { openTask } = useApp();
  const taskTip = useTaskTip();
  if (!list.length) return <div className="box"><div className="more">{empty}</div></div>;
  return <div className="box">
    {list.slice(0, max).map(t => <div className="tline" key={t.id} onClick={() => openTask(t.id)} {...taskTip(t)}>
      <StatusIcon status={t.status} className="icon" /><span className="tid">{t.id}</span><span className="tt">{t.title}</span>
      <Avatars list={t.assignees} /><span className="td">{right(t)}</span>
    </div>)}
    {list.length > max && <div className="more">+ {list.length - max} autre(s)</div>}
  </div>;
}

export function Dashboard({ reportsCount, lastReport, openTheme }: { reportsCount: number; lastReport?: string; openTheme: (th: string) => void }){
  const { data, d, filter, togglePerson } = useApp();
  const td = todayD(), list = d.tasks.filter(t => taskMatches(d, filter, t)), c = countSt(list), n = list.length;
  const late = list.filter(isLate).sort((a, b) => +a.endD! - +b.endD!);
  const days = weekDays(defaultWeek()), wk = list.filter(t => days.some(x => activeOn(t, x)));
  const soon = list.filter(t => t.status !== 'done' && t.endD && t.endD >= td && t.endD <= addDays(td, 14)).sort((a, b) => +a.endD! - +b.endD!);
  const unplanned = list.filter(t => !t.segs.length).length, nobody = list.filter(t => !t.assignees.length).length;
  const dl = deliverables(list), dlDone = dl.filter(x => x.task.status === 'done').length;
  const pool = d.tasks.filter(t => taskMatches(d, filter, t, true));
  const themes = d.themes.map(name => ({ name, list: list.filter(t => themeOf(t) === name) })).filter(x => x.list.length);

  if (!n) return <div className="panel"><div className="empty">Aucune tâche ne correspond à ce filtre.</div></div>;
  return <>
    <div className="panel">
      <section><h2>Indicateurs <StLegend /></h2><div className="kpis">
        <Kpi label="Avancement" value={`${pctDone(list)} %`} sub={<>{c.done} / {n} actions faites<ProgressBar list={list} label="Toutes les actions" /></>} />
        <Kpi label="En cours" value={c.in_progress} sub="actions démarrées" />
        <Kpi label="À faire" value={c.todo} sub={unplanned ? `dont ${unplanned} non planifiée(s)` : 'toutes planifiées'} />
        <Kpi label="En retard" value={late.length ? `⚠ ${late.length}` : 0} sub="échéance passée, action non faite" alert={late.length > 0} />
        <Kpi label="Cette semaine" value={wk.length} sub={`actions du ${fmtDM(days[0])} au ${fmtDM(days[4])}`} />
        <Kpi label="Livrables" value={`${dlDone} / ${dl.length}`} sub="livrés / attendus" />
        <Kpi label="Comptes rendus" value={reportsCount} sub={lastReport ? `dernier : ${fmtIso(lastReport)}` : 'aucun pour l\'instant'} />
        <Kpi label="Participants" value={d.participants.length} sub={nobody ? `${nobody} action(s) sans responsable` : 'chaque action a un responsable'} />
      </div></section>

      <section><h2>Participants <span className="hint">cliquer sur une carte pour filtrer toutes les vues</span></h2><div className="pgrid">
        {d.participants.map(p => {
          const mine = pool.filter(t => t.assignees.includes(p)), pc = countSt(mine), pl = mine.filter(isLate).length;
          const pw = mine.filter(t => days.some(x => activeOn(t, x))).length;
          const next = mine.filter(t => t.status !== 'done' && t.endD && t.endD >= td).sort((a, b) => +a.endD! - +b.endD!)[0];
          const offs = (data.personOffDays[p] || []).filter(iso => iso >= isoDate(td)).sort();
          const off30 = offs.filter(iso => iso <= isoDate(addDays(td, 30))).length;
          const sel = filter.people.has(p);
          return <div key={p} className={`pcard${sel ? ' active' : filter.people.size ? ' dim' : ''}`} role="button" tabIndex={0} aria-pressed={sel}
            onClick={() => togglePerson(p)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); togglePerson(p); } }}>
            <div className="ph"><Avatar p={p} /><span>{p}</span>{data.participants.find(x => x.name === p)?.hasAccount === false && <span className="badge">sans compte</span>}</div>
            <div className="pn"><span><b>{mine.length}</b> action(s)</span><span><b>{pc.done}</b> faite(s)</span><span><b>{pc.in_progress}</b> en cours</span>{pl > 0 && <span className="late">⚠ {pl} en retard</span>}</div>
            <ProgressBar list={mine} label={p} />
            <div className="pl">Cette semaine : <b>{pw}</b> action(s)</div>
            <div className="pl" title={next ? `[${next.id}] ${next.title}` : undefined}>Prochaine échéance : {next ? <><b>{dayLabel(next.endD!)}</b> · {next.id} {next.title}</> : '—'}</div>
            <div className="pl">Absences : {offs.length ? <>prochaine le <b>{dayLabel(parseDate(offs[0]))}</b> · {off30} j sur 30 j</> : 'aucune prévue'}</div>
          </div>;
        })}
      </div></section>

      <section><h2>Avancement par thème <span className="hint">cliquer sur une ligne pour l&apos;ouvrir dans le planning</span></h2><div className="box"><table className="tbl">
        <thead><tr><th>Thème</th><th style={{ width: '28%' }}>Avancement</th><th className="num">Actions</th><th className="num">Faites</th><th className="num">En cours</th><th className="num">En retard</th><th>Fin prévue</th></tr></thead>
        <tbody>{themes.map(x => {
          const tc = countSt(x.list), tl = x.list.filter(isLate).length, st = stats(d, x.list);
          return <tr key={x.name} onClick={() => openTheme(x.name)}>
            <td><span className="macro-swatch" style={{ background: themeColor(d, x.name), display: 'inline-block', verticalAlign: -1, marginRight: 6 }} />{x.name}</td>
            <td><ProgressBar list={x.list} label={x.name} /></td><td className="num">{x.list.length}</td><td className="num">{tc.done}</td><td className="num">{tc.in_progress}</td>
            <td className="num">{tl ? <span className="late">⚠ {tl}</span> : 0}</td><td>{st.endD ? fmtShort(st.endD) : '—'}</td>
          </tr>;
        })}</tbody>
      </table></div></section>

      <div className="grid2">
        <section><h2>En retard <span className="hint">échéance passée, action non faite</span></h2><TaskLines list={late} empty="Aucune action en retard." right={t => <span className="late">{dayLabel(t.endD!)}</span>} /></section>
        <section><h2>Échéances des 14 prochains jours</h2><TaskLines list={soon} empty="Aucune échéance dans les 14 prochains jours." right={t => dayLabel(t.endD!)} /></section>
      </div>
    </div>
    <div className="footer">Tableau de bord · {n} / {d.tasks.length} actions prises en compte{filter.people.size ? ` · filtre : ${[...filter.people].join(', ')}` : ''}</div>
  </>;
}
