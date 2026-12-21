'use server';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { getProjectData } from '@/lib/data';
import { requireUser, AuthError } from '@/lib/session';
import type { ActionResult, ReportInput, Segment, Status, TaskInput } from '@/lib/types';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES: Status[] = ['todo', 'in_progress', 'done'];
class UserError extends Error {}

// Exécute une modification puis renvoie les données à jour ; les erreurs attendues deviennent un message lisible
async function run(fn: (who: string) => Promise<void>): Promise<ActionResult> {
  try {
    const s = await requireUser();
    await fn(s.user.name);
    return { ok: true, data: await getProjectData() };
  } catch (e) {
    if (e instanceof UserError || e instanceof AuthError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: 'Erreur inattendue : la modification n\'a pas été enregistrée.' };
  }
}

export async function refreshData(): Promise<ActionResult> { return run(async () => {}); }

async function participantIds(names: string[]){
  if (!names.length) return [];
  const rows = await db.select().from(schema.participant).where(inArray(schema.participant.name, names));
  const byName = new Map(rows.map(r => [r.name, r.id]));
  const unknown = names.filter(n => !byName.has(n));
  if (unknown.length) throw new UserError(`Participant(s) inconnu(s) : ${unknown.join(', ')}. Un administrateur doit d'abord l'ajouter.`);
  return names.map(n => byName.get(n)!);
}

function checkSegments(segs: Segment[]){
  for (const [s, e] of segs){
    if (!ISO.test(s) || !ISO.test(e)) throw new UserError('Date invalide.');
    if (e < s) throw new UserError(`La fin (${e}) est avant le début (${s}).`);
  }
  return [...segs].sort((a, b) => a[0].localeCompare(b[0]));
}
const clean = (v?: string) => { const t = (v ?? '').trim(); return t || null; };

async function ensureStage(epic: string){
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${schema.stage.position}), -1)` }).from(schema.stage);
  await db.insert(schema.stage).values({ name: epic, position: max + 1 }).onConflictDoNothing();
}

// ───────────── Tâches ─────────────
export async function saveTask(input: TaskInput, originalId: string | null, baseUpdatedAt: number | null): Promise<ActionResult> {
  return run(async who => {
    const id = input.id.trim(), title = input.title.trim(), epic = input.epic.trim();
    if (!id) throw new UserError('L\'identifiant est obligatoire.');
    if (/[|,\s]/.test(id)) throw new UserError('L\'identifiant ne doit contenir ni espace, ni virgule, ni « | ».');
    if (!title) throw new UserError('Le titre est obligatoire.');
    if (!epic) throw new UserError('L\'étape est obligatoire.');
    if (!STATUSES.includes(input.status)) throw new UserError('Statut invalide.');
    const segments = checkSegments(input.segments);
    const assignees = await participantIds([...new Set(input.assignees)]);
    const deps = [...new Set(input.deps)].filter(d => d !== id);
    if (deps.length){
      const found = await db.select({ id: schema.task.id }).from(schema.task).where(inArray(schema.task.id, deps));
      const missing = deps.filter(d => !found.some(f => f.id === d) && d !== originalId);
      if (missing.length) throw new UserError(`Dépendance(s) inconnue(s) : ${missing.join(', ')}`);
    }
    const values = {
      id, title, epic, theme: clean(input.theme), subtheme: clean(input.subtheme), status: input.status,
      flux: clean(input.flux), priority: clean(input.priority), phase: clean(input.phase), issueNum: clean(input.issueNum)?.replace(/^#/, '') ?? null,
      special: clean(input.special), assignees, deps, segments, notes: input.notes.map(n => n.trim()).filter(Boolean),
      updatedAt: new Date(), updatedBy: who,
    };
    await ensureStage(epic);
    if (originalId){
      const [cur] = await db.select().from(schema.task).where(eq(schema.task.id, originalId));
      if (!cur) throw new UserError(`La tâche ${originalId} a été supprimée entre-temps.`);
      // Modification concurrente : refuser plutôt qu'écraser le travail d'un collègue
      if (baseUpdatedAt != null && cur.updatedAt.getTime() !== baseUpdatedAt)
        throw new UserError(`La tâche ${originalId} vient d'être modifiée par ${cur.updatedBy || 'quelqu\'un d\'autre'}. Fermez la fenêtre pour voir la nouvelle version, puis refaites votre modification.`);
      if (id !== originalId){
        const [clash] = await db.select({ id: schema.task.id }).from(schema.task).where(eq(schema.task.id, id));
        if (clash) throw new UserError(`L'identifiant ${id} existe déjà.`);
      }
      await db.batch([
        db.update(schema.task).set(values).where(eq(schema.task.id, originalId)),
        // Renommage : mettre à jour les dépendances et les comptes rendus qui citent l'ancienne tâche
        ...(id !== originalId ? [
          db.update(schema.task).set({ deps: sql`(select json_group_array(case when value = ${originalId} then ${id} else value end) from json_each(${schema.task.deps}))` })
            .where(sql`exists (select 1 from json_each(${schema.task.deps}) where value = ${originalId})`),
          db.update(schema.report).set({ tasks: sql`(select json_group_array(case when value = ${originalId} then ${id} else value end) from json_each(${schema.report.tasks}))` })
            .where(sql`exists (select 1 from json_each(${schema.report.tasks}) where value = ${originalId})`),
        ] : []),
      ]);
    } else {
      const [clash] = await db.select({ id: schema.task.id }).from(schema.task).where(eq(schema.task.id, id));
      if (clash) throw new UserError(`L'identifiant ${id} existe déjà.`);
      // Nouvelle tâche : après la dernière tâche de la même étape, sinon à la fin
      const all = await db.select({ epic: schema.task.epic, position: schema.task.position }).from(schema.task).orderBy(schema.task.position);
      let position = all.length ? all[all.length - 1].position + 1 : 0;
      const lastIdx = all.map(t => t.epic).lastIndexOf(epic);
      if (lastIdx >= 0) position = lastIdx + 1 < all.length ? (all[lastIdx].position + all[lastIdx + 1].position) / 2 : all[lastIdx].position + 1;
      await db.insert(schema.task).values({ ...values, position });
    }
  });
}

export async function deleteTask(id: string): Promise<ActionResult> {
  return run(async () => {
    await db.batch([
      db.delete(schema.task).where(eq(schema.task.id, id)),
      db.update(schema.task).set({ deps: sql`(select json_group_array(value) from json_each(${schema.task.deps}) where value != ${id})` })
        .where(sql`exists (select 1 from json_each(${schema.task.deps}) where value = ${id})`),
      db.update(schema.report).set({ tasks: sql`(select json_group_array(value) from json_each(${schema.report.tasks}) where value != ${id})` })
        .where(sql`exists (select 1 from json_each(${schema.report.tasks}) where value = ${id})`),
    ]);
  });
}

// Glisser-déposer dans le planning : nouvelles dates d'une tâche
export async function setTaskSegments(id: string, segments: Segment[]): Promise<ActionResult> {
  return run(async who => {
    const segs = checkSegments(segments);
    await db.update(schema.task).set({ segments: segs, updatedAt: new Date(), updatedBy: who }).where(eq(schema.task.id, id));
  });
}

export async function setTaskStatus(id: string, status: Status): Promise<ActionResult> {
  return run(async who => {
    if (!STATUSES.includes(status)) throw new UserError('Statut invalide.');
    await db.update(schema.task).set({ status, updatedAt: new Date(), updatedBy: who }).where(eq(schema.task.id, id));
  });
}

// ───────────── Comptes rendus ─────────────
export async function saveReport(input: ReportInput, originalId: string | null): Promise<ActionResult> {
  return run(async who => {
    const title = input.title.trim();
    if (!ISO.test(input.date)) throw new UserError('La date est obligatoire.');
    if (!title) throw new UserError('Le titre est obligatoire.');
    const ids = [...new Set(input.tasks)];
    if (ids.length){
      const found = await db.select({ id: schema.task.id }).from(schema.task).where(inArray(schema.task.id, ids));
      const missing = ids.filter(d => !found.some(f => f.id === d));
      if (missing.length) throw new UserError(`Action(s) inconnue(s) : ${missing.join(', ')}`);
    }
    const values = { date: input.date, title, participants: await participantIds([...new Set(input.participants)]), tasks: ids,
      content: input.content.map(c => c.trim()).filter(Boolean), updatedAt: new Date(), updatedBy: who };
    if (originalId) await db.update(schema.report).set(values).where(eq(schema.report.id, originalId));
    else {
      const rows = await db.select({ id: schema.report.id }).from(schema.report);
      const n = Math.max(0, ...rows.map(r => +(/^CR-(\d+)$/.exec(r.id)?.[1] ?? 0))) + 1;
      await db.insert(schema.report).values({ id: 'CR-' + String(n).padStart(2, '0'), ...values, createdBy: who });
    }
  });
}

export async function deleteReport(id: string): Promise<ActionResult> {
  return run(async () => { await db.delete(schema.report).where(eq(schema.report.id, id)); });
}

// ───────────── Jours off ─────────────
async function offOwner(person: string | null){
  if (!person) return null;
  return (await participantIds([person]))[0];
}
export async function addOffDays(person: string | null, from: string, to: string): Promise<ActionResult> {
  return run(async () => {
    if (!ISO.test(from) || (to && !ISO.test(to))) throw new UserError('Date invalide.');
    const [a, b] = [from, to || from].sort();
    const pid = await offOwner(person);
    const existing = await db.select({ date: schema.offDay.date }).from(schema.offDay)
      .where(pid ? eq(schema.offDay.participantId, pid) : isNull(schema.offDay.participantId));
    const have = new Set(existing.map(e => e.date)), rows: { date: string; participantId: string | null }[] = [];
    for (let d = new Date(a + 'T12:00:00Z'); d.toISOString().slice(0, 10) <= b; d.setUTCDate(d.getUTCDate() + 1)){
      const iso = d.toISOString().slice(0, 10);
      if (!have.has(iso)) rows.push({ date: iso, participantId: pid });
      if (rows.length > 366) throw new UserError('Période trop longue (un an maximum).');
    }
    if (rows.length) await db.insert(schema.offDay).values(rows);
  });
}
export async function removeOffDay(person: string | null, date: string): Promise<ActionResult> {
  return run(async () => {
    const pid = await offOwner(person);
    await db.delete(schema.offDay).where(and(eq(schema.offDay.date, date), pid ? eq(schema.offDay.participantId, pid) : isNull(schema.offDay.participantId)));
  });
}
export async function setWeekendsOff(on: boolean): Promise<ActionResult> {
  return run(async () => {
    await db.insert(schema.setting).values({ key: 'weekendsOff', value: String(on) })
      .onConflictDoUpdate({ target: schema.setting.key, set: { value: String(on) } });
  });
}
