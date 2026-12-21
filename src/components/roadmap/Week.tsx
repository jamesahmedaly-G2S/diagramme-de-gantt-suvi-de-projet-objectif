'use client';
import { setTaskStatus } from '@/app/actions';
import { activeOn, addDays, countSt, dayLabel, defaultWeek, isLate, isoDate, isoWeek, peopleOffOn, pctDone, STATUS_LABEL, STATUS_ORDER, taskMatches, teamOffReason, todayD, weekDays, type DTask } from './model';
import { Avatars, Kpi, ProgressBar, StatusIcon, StLegend, useApp, useTaskTip } from './ui';

export function Week({ weekStart, setWeekStart }: { weekStart: Date; setWeekStart: (d: Date) => void }){
  const { data, d, filter, mutate, openTask, tip, hideTip } = useApp();
  const taskTip = useTaskTip();
  const days = weekDays(weekStart), td = todayD(), list = d.tasks.filter(t => taskMatches(d, filter, t));
  const wk = list.filter(t => days.some(x => activeOn(t, x)));
  const work = days.filter(x => !teamOffReason(data, x));
  const cont = wk.filter(t => work.length > 1 && work.every(x => activeOn(t, x)));   // actions qui couvrent toute la semaine
  const due = wk.filter(t => t.endD! >= days[0] && t.endD! <= days[4]);
  const c = countSt(wk), late = wk.filter(isLate).length;
  const isCur = +weekStart === +defaultWeek();

  const card = (t: DTask, day: Date | null) => {
    const next = STATUS_ORDER[(STATUS_ORDER.indexOf(t.status) + 1) % 3];
    const absent = day ? t.assignees.filter(p => (data.personOffDays[p] || []).includes(isoDate(day))) : [];
    const lt = isLate(t);
    return <div key={t.id + (day ? +day : 'c')} className={`wcard${lt ? ' is-late' : ''}${t.status === 'done' ? ' is-done' : ''}`} onClick={() => openTask(t.id)} {...taskTip(t)}>
      <button className="stbtn" aria-label={`Statut ${STATUS_LABEL[t.status]} : passer à ${STATUS_LABEL[next]}`}
        onClick={e => { e.stopPropagation(); hideTip(); mutate(() => setTaskStatus(t.id, next)); }}
        onMouseMove={e => { e.stopPropagation(); tip(e, <div className="t-row">{STATUS_LABEL[t.status]} · cliquer pour passer à « {STATUS_LABEL[next]} »</div>); }}>
        <StatusIcon status={t.status} />
      </button>
      <div className="wc">
        <span className="wt"><span className="tid">{t.id}</span> {t.title}</span>
        <span className="wm">
          {t.assignees.length ? <Avatars list={t.assignees} /> : <span>Sans responsable</span>}
          {t.endD && +t.startD! !== +t.endD && (day && +t.endD === +day ? <span><b>Dernier jour</b></span> : <span>jusqu&apos;au {dayLabel(t.endD)}</span>)}
          {lt && <span className="late">⚠ En retard</span>}
          {absent.length > 0 && <span className="late">⚠ {absent.join(', ')} absent(s)</span>}
        </span>
      </div>
    </div>;
  };

  return <>
    <div className="panel">
      <section><div className="wnav">
        <button className="ghbtn" aria-label="Semaine précédente" onClick={() => setWeekStart(addDays(weekStart, -7))}>◀</button>
        <button className={`ghbtn${isCur ? ' on' : ''}`} onClick={() => setWeekStart(defaultWeek())}>Cette semaine</button>
        <button className="ghbtn" aria-label="Semaine suivante" onClick={() => setWeekStart(addDays(weekStart, 7))}>▶</button>
        <h2>Semaine {isoWeek(weekStart)} · du {dayLabel(days[0])} au {dayLabel(days[4])}/{days[4].getFullYear()}</h2>
      </div></section>
      <section><div className="kpis">
        <Kpi label="Avancement de la semaine" value={`${pctDone(wk)} %`} sub={<>{c.done} / {wk.length} faites<ProgressBar list={wk} label="Semaine" /></>} />
        <Kpi label="Actions de la semaine" value={wk.length} sub={cont.length ? `dont ${cont.length} en continu` : 'aucune en continu'} />
        <Kpi label="En cours" value={c.in_progress} sub="actions démarrées" />
        <Kpi label="À faire" value={c.todo} sub="pas encore démarrées" />
        <Kpi label="En retard" value={late ? `⚠ ${late}` : 0} sub="échéance passée, non faite" alert={late > 0} />
        <Kpi label="Échéances de la semaine" value={due.length} sub={`${due.filter(t => t.status === 'done').length} déjà faite(s)`} />
      </div><div style={{ marginTop: 8 }}><StLegend /></div></section>
      {cont.length > 0 && <section><h2>En continu toute la semaine <span className="hint">{cont.length} action(s)</span></h2><div className="cont">{cont.map(t => card(t, null))}</div></section>}
      <section><h2>Du lundi au vendredi <span className="hint">cliquer sur le rond pour avancer le statut (à faire → en cours → fait), sur la carte pour modifier l&apos;action</span></h2>
        <div className="wgrid">{days.map(day => {
          const reason = teamOffReason(data, day), absent = peopleOffOn(data, d.participants, isoDate(day)).filter(p => !filter.people.size || filter.people.has(p));
          const items = wk.filter(t => !cont.includes(t) && activeOn(t, day)), dc = countSt(items), isToday = +day === +td;
          return <div key={+day} className={`wday${reason ? ' off' : ''}${isToday ? ' today' : ''}`}>
            <div className="wh"><b>{dayLabel(day)}{isToday ? ' · aujourd\'hui' : ''}</b>
              <span className="hint">{reason ? reason + ' · ' : ''}{items.length} action(s){items.length ? ` · ${dc.done} faite(s)` : ''}</span>
              {absent.length > 0 && <span className="hint">Absent(s) : {absent.join(', ')}</span>}</div>
            <div className="wb">{items.length ? items.map(t => card(t, day)) : <span className="hint" style={{ padding: 4 }}>Rien de prévu</span>}</div>
          </div>;
        })}</div></section>
    </div>
    <div className="footer">Semaine {isoWeek(weekStart)} · {wk.length} action(s) · {pctDone(wk)} % faites{filter.people.size ? ` · filtre : ${[...filter.people].join(', ')}` : ''}</div>
  </>;
}
