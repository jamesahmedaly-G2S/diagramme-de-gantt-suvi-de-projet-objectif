import 'server-only';
import { asc } from 'drizzle-orm';
import { db, schema } from '@/db';
import type { ProjectData, Status, Task } from './types';

const opt = (v: string | null) => (v == null || v === '' ? undefined : v);

export async function getProjectData(): Promise<ProjectData> {
  const [parts, stages, tasks, offs, settings, reports] = await Promise.all([
    db.select().from(schema.participant).orderBy(asc(schema.participant.position), asc(schema.participant.name)),
    db.select().from(schema.stage).orderBy(asc(schema.stage.position)),
    db.select().from(schema.task).orderBy(asc(schema.task.position)),
    db.select().from(schema.offDay).orderBy(asc(schema.offDay.date)),
    db.select().from(schema.setting),
    db.select().from(schema.report),
  ]);
  const nameOf = new Map(parts.map(p => [p.id, p.name]));
  const names = (ids: string[]) => ids.map(id => nameOf.get(id)).filter((n): n is string => !!n);
  const personOffDays: Record<string, string[]> = {};
  const offDays: string[] = [];
  for (const o of offs){
    if (!o.participantId) offDays.push(o.date);
    else { const n = nameOf.get(o.participantId); if (n) (personOffDays[n] ||= []).push(o.date); }
  }
  return {
    participants: parts.map(p => ({ id: p.id, name: p.name, hasAccount: !!p.userId })),
    stages: stages.map(s => s.name),
    tasks: tasks.map((t): Task => ({
      id: t.id, title: t.title, epic: t.epic, theme: opt(t.theme), subtheme: opt(t.subtheme), status: t.status as Status,
      flux: opt(t.flux), priority: opt(t.priority), phase: opt(t.phase), issueNum: opt(t.issueNum), special: opt(t.special),
      assignees: names(t.assignees), deps: t.deps, segments: t.segments, notes: t.notes,
      updatedAt: t.updatedAt.getTime(), updatedBy: opt(t.updatedBy),
    })),
    weekendsOff: (settings.find(s => s.key === 'weekendsOff')?.value ?? 'true') === 'true',
    offDays: [...new Set(offDays)].sort(),
    personOffDays,
    reports: reports.map(r => ({ id: r.id, date: r.date, title: r.title, participants: names(r.participants), tasks: r.tasks, content: r.content, updatedBy: opt(r.updatedBy) })),
  };
}
