// Importe la roadmap de legacy/index.html (ou d'un autre fichier passé en argument) dans la base.
// Usage : npm run db:seed [-- chemin/vers/page.html] [-- --force]
import { config } from 'dotenv';
config({ path: '.env.local' }); config();
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db, schema } from '../src/db';

type Legacy = {
  participants?: string[]; stages?: string[]; weekendsOff?: boolean; offDays?: string[]; personOffDays?: Record<string, string[]>;
  tasks: { id: string; title: string; epic?: string; theme?: string; subtheme?: string; status?: string; flux?: string; priority?: string; phase?: string;
    issueNum?: string; special?: string; assignees?: string[]; deps?: string[]; segments?: [string, string][]; start?: string; end?: string; notes?: string[] }[];
  reports?: { id: string; date: string; title: string; participants?: string[]; tasks?: string[]; content?: string[] }[];
};

const args = process.argv.slice(2);
const force = args.includes('--force');
const file = args.find(a => !a.startsWith('--')) || 'legacy/index.html';
const html = readFileSync(file, 'utf8');
const m = /^const DATA = (.*);\r?$/m.exec(html);
if (!m) throw new Error(`Aucune ligne « const DATA = … » dans ${file}`);
const D: Legacy = JSON.parse(m[1]);

async function main(){
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(schema.task);
  if (Number(n) && !force){ console.log(`La base contient déjà ${n} tâche(s) : rien n'est importé (ajouter --force pour tout remplacer).`); return; }
  if (force) await db.batch([db.delete(schema.report), db.delete(schema.offDay), db.delete(schema.task), db.delete(schema.stage), db.delete(schema.setting)]);

  // Participants : liste déclarée + assignés + personnes avec des absences ; on garde ceux qui existent déjà (comptes reliés)
  const names: string[] = [];
  const add = (p?: string) => { if (p && !names.includes(p)) names.push(p); };
  (D.participants || []).forEach(add);
  D.tasks.forEach(t => (t.assignees || []).forEach(add));
  Object.keys(D.personOffDays || {}).forEach(add);
  (D.reports || []).forEach(r => (r.participants || []).forEach(add));
  const existing = await db.select().from(schema.participant);
  const idOf = new Map(existing.map(p => [p.name, p.id]));
  const newParts = names.filter(p => !idOf.has(p)).map((name) => { const id = randomUUID(); idOf.set(name, id); return { id, name, position: names.indexOf(name) }; });
  if (newParts.length) await db.insert(schema.participant).values(newParts);
  const ids = (l?: string[]) => (l || []).map(p => idOf.get(p)!).filter(Boolean);

  const stages: string[] = [];
  (D.stages || []).forEach(s => { if (!stages.includes(s)) stages.push(s); });
  D.tasks.forEach(t => { const e = t.epic || 'Sans étape'; if (!stages.includes(e)) stages.push(e); });
  await db.insert(schema.stage).values(stages.map((name, position) => ({ name, position })));

  const opt = (v?: string) => (v == null || v === '' ? null : String(v));
  const rows = D.tasks.map((t, i) => ({
    id: String(t.id), title: t.title || '', epic: t.epic || 'Sans étape', theme: opt(t.theme), subtheme: opt(t.subtheme),
    status: (['done', 'in_progress'].includes(t.status || '') ? t.status : 'todo') as 'todo' | 'in_progress' | 'done',
    flux: opt(t.flux), priority: opt(t.priority), phase: opt(t.phase), issueNum: opt(t.issueNum), special: opt(t.special),
    assignees: ids(t.assignees), deps: (t.deps || []).map(String),
    segments: t.segments || (t.start && t.end ? [[t.start, t.end] as [string, string]] : []),
    notes: t.notes || [], position: i, updatedBy: 'Import de la roadmap',
  }));
  for (let i = 0; i < rows.length; i += 50) await db.insert(schema.task).values(rows.slice(i, i + 50));

  const offs = [
    ...(D.offDays || []).map(date => ({ date, participantId: null as string | null })),
    ...Object.entries(D.personOffDays || {}).flatMap(([p, days]) => days.map(date => ({ date, participantId: idOf.get(p)! }))),
  ];
  for (let i = 0; i < offs.length; i += 100) await db.insert(schema.offDay).values(offs.slice(i, i + 100));
  await db.insert(schema.setting).values({ key: 'weekendsOff', value: String(D.weekendsOff !== false) });
  if (D.reports?.length) await db.insert(schema.report).values(D.reports.map(r => ({
    id: r.id, date: r.date, title: r.title, participants: ids(r.participants), tasks: r.tasks || [], content: r.content || [], createdBy: 'Import de la roadmap' })));

  console.log(`Importé depuis ${file} : ${rows.length} tâches, ${stages.length} étapes, ${names.length} participants (${newParts.length} nouveaux), ${offs.length} jours off, ${D.reports?.length || 0} compte(s) rendu(s).`);
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
