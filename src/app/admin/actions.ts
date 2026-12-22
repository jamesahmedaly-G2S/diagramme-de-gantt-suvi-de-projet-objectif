'use server';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { requireAdmin, AuthError } from '@/lib/session';
import { createAccount, findUserByEmail, sendPasswordLink, newId, EMAIL } from '@/lib/accounts';

export interface AdminRow {
  participantId: string | null;
  name: string;
  userId: string | null;
  email: string | null;
  role: string | null;
  banned: boolean;
  twoFactor: boolean;
  lastSeen: number | null;
  tasks: number;
}
export type AdminResult = { ok: true; rows: AdminRow[]; message?: string } | { ok: false; error: string };
class UserError extends Error {}

async function run(fn: (me: { id: string }) => Promise<string | void>): Promise<AdminResult> {
  try {
    const s = await requireAdmin();
    const message = await fn(s.user);
    return { ok: true, rows: await listRows(), message: message || undefined };
  } catch (e) {
    if (e instanceof UserError || e instanceof AuthError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: e instanceof Error && /e-mail/i.test(e.message) ? e.message : 'Erreur inattendue : l\'opération n\'a pas abouti.' };
  }
}

// Une ligne par participant, plus les comptes qui ne sont reliés à aucun participant
// (non exportée : toute fonction exportée d'un fichier 'use server' est appelable depuis le navigateur)
async function listRows(): Promise<AdminRow[]> {
  const [parts, users, sessions, tasks] = await Promise.all([
    db.select().from(schema.participant).orderBy(schema.participant.position, schema.participant.name),
    db.select().from(schema.user),
    db.select({ userId: schema.session.userId, last: sql<number>`max(${schema.session.updatedAt})` }).from(schema.session).groupBy(schema.session.userId),
    db.select({ assignees: schema.task.assignees }).from(schema.task),
  ]);
  const lastSeen = new Map(sessions.map(s => [s.userId, Number(s.last)]));
  const row = (p: typeof parts[number] | null, u: typeof users[number] | undefined): AdminRow => ({
    participantId: p?.id ?? null, name: p?.name ?? u!.name, userId: u?.id ?? null, email: u?.email ?? null,
    role: u?.role ?? null, banned: !!u?.banned, twoFactor: !!u?.twoFactorEnabled, lastSeen: u ? lastSeen.get(u.id) ?? null : null,
    tasks: p ? tasks.filter(t => t.assignees.includes(p.id)).length : 0,
  });
  const linked = new Set(parts.map(p => p.userId).filter(Boolean));
  return [...parts.map(p => row(p, users.find(u => u.id === p.userId))), ...users.filter(u => !linked.has(u.id)).map(u => row(null, u))];
}
export async function getRows(): Promise<AdminResult> { return run(async () => {}); }

async function adminCount(){ const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(schema.user).where(and(eq(schema.user.role, 'admin'), eq(schema.user.banned, false))); return Number(n); }
async function getUser(id: string){ const [u] = await db.select().from(schema.user).where(eq(schema.user.id, id)); if (!u) throw new UserError('Compte introuvable.'); return u; }
async function checkEmail(email: string){
  const e = email.trim().toLowerCase();
  if (!EMAIL.test(e)) throw new UserError('Adresse e-mail invalide.');
  if (await findUserByEmail(e)) throw new UserError(`Un compte existe déjà avec l'adresse ${e}.`);
  return e;
}

export async function addParticipant(name: string, email: string): Promise<AdminResult> {
  return run(async () => {
    const n = name.trim();
    if (!n) throw new UserError('Le nom est obligatoire.');
    if (/[|,]/.test(n)) throw new UserError('Le nom ne doit contenir ni virgule ni « | ».');
    const [clash] = await db.select().from(schema.participant).where(eq(schema.participant.name, n));
    if (clash) throw new UserError(`Le participant ${n} existe déjà.`);
    const e = email.trim() ? await checkEmail(email) : null;
    const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${schema.participant.position}), -1)` }).from(schema.participant);
    let userId: string | null = null;
    if (e) userId = (await createAccount(e, n)).id;
    await db.insert(schema.participant).values({ id: newId(), name: n, userId, position: Number(max) + 1 });
    if (e){ await sendPasswordLink(e); return `${n} ajouté(e) ; invitation envoyée à ${e}.`; }
    return `${n} ajouté(e), sans compte.`;
  });
}

export async function renameParticipant(participantId: string, name: string): Promise<AdminResult> {
  return run(async () => {
    const n = name.trim();
    if (!n || /[|,]/.test(n)) throw new UserError('Nom invalide.');
    const [clash] = await db.select().from(schema.participant).where(and(eq(schema.participant.name, n), ne(schema.participant.id, participantId)));
    if (clash) throw new UserError(`Le participant ${n} existe déjà.`);
    const [p] = await db.select().from(schema.participant).where(eq(schema.participant.id, participantId));
    if (!p) throw new UserError('Participant introuvable.');
    await db.update(schema.participant).set({ name: n }).where(eq(schema.participant.id, participantId));
    if (p.userId) await db.update(schema.user).set({ name: n }).where(eq(schema.user.id, p.userId));
    return `Renommé en ${n}.`;
  });
}

// Participant existant (ex. issu de l'ancienne roadmap) : lui créer un compte et l'inviter
export async function inviteParticipant(participantId: string, email: string): Promise<AdminResult> {
  return run(async () => {
    const [p] = await db.select().from(schema.participant).where(eq(schema.participant.id, participantId));
    if (!p) throw new UserError('Participant introuvable.');
    if (p.userId) throw new UserError(`${p.name} a déjà un compte.`);
    const e = await checkEmail(email);
    const u = await createAccount(e, p.name);
    await db.update(schema.participant).set({ userId: u.id }).where(eq(schema.participant.id, participantId));
    await sendPasswordLink(e);
    return `Invitation envoyée à ${p.name} (${e}).`;
  });
}

// Renvoyer l'invitation (compte pas encore configuré) ou un lien de changement de mot de passe
export async function sendLink(userId: string): Promise<AdminResult> {
  return run(async () => {
    const u = await getUser(userId);
    if (u.banned) throw new UserError('Ce compte est désactivé : le réactiver d\'abord.');
    await sendPasswordLink(u.email);
    return u.twoFactorEnabled ? `Lien de changement de mot de passe envoyé à ${u.email}.` : `Invitation renvoyée à ${u.email}.`;
  });
}

export async function setAdmin(userId: string, makeAdmin: boolean): Promise<AdminResult> {
  return run(async () => {
    const u = await getUser(userId);
    if (!makeAdmin && u.role === 'admin' && await adminCount() <= 1) throw new UserError('Impossible : il doit rester au moins un administrateur.');
    await db.update(schema.user).set({ role: makeAdmin ? 'admin' : 'user', updatedAt: new Date() }).where(eq(schema.user.id, userId));
    return makeAdmin ? `${u.name} est maintenant administrateur.` : `${u.name} n'est plus administrateur.`;
  });
}

export async function setBanned(userId: string, banned: boolean): Promise<AdminResult> {
  return run(async me => {
    if (banned && userId === me.id) throw new UserError('Vous ne pouvez pas désactiver votre propre compte.');
    const u = await getUser(userId);
    if (banned && u.role === 'admin' && await adminCount() <= 1) throw new UserError('Impossible : il doit rester au moins un administrateur actif.');
    await db.batch([
      db.update(schema.user).set({ banned, banReason: banned ? 'Désactivé par un administrateur' : null, updatedAt: new Date() }).where(eq(schema.user.id, userId)),
      ...(banned ? [db.delete(schema.session).where(eq(schema.session.userId, userId))] : []),
    ]);
    return banned ? `Compte de ${u.name} désactivé : ses sessions sont fermées.` : `Compte de ${u.name} réactivé.`;
  });
}

// Téléphone perdu : la personne devra reconfigurer la double authentification à sa prochaine connexion
export async function resetTwoFactor(userId: string): Promise<AdminResult> {
  return run(async () => {
    const u = await getUser(userId);
    await db.batch([
      db.delete(schema.twoFactor).where(eq(schema.twoFactor.userId, userId)),
      db.update(schema.user).set({ twoFactorEnabled: false, updatedAt: new Date() }).where(eq(schema.user.id, userId)),
      db.delete(schema.session).where(eq(schema.session.userId, userId)),
    ]);
    return `Double authentification de ${u.name} réinitialisée : elle sera redemandée à sa prochaine connexion.`;
  });
}

export async function deleteAccount(userId: string): Promise<AdminResult> {
  return run(async me => {
    if (userId === me.id) throw new UserError('Vous ne pouvez pas supprimer votre propre compte.');
    const u = await getUser(userId);
    if (u.role === 'admin' && await adminCount() <= 1) throw new UserError('Impossible : il doit rester au moins un administrateur.');
    await db.delete(schema.user).where(eq(schema.user.id, userId));   // le participant reste, sans compte
    return `Compte de ${u.name} supprimé. Ses actions restent dans le planning.`;
  });
}

// Retire le participant du projet : de ses actions, des comptes rendus, ses absences ; et supprime son compte s'il en a un
export async function removeParticipant(participantId: string): Promise<AdminResult> {
  return run(async me => {
    const [p] = await db.select().from(schema.participant).where(eq(schema.participant.id, participantId));
    if (!p) throw new UserError('Participant introuvable.');
    if (p.userId === me.id) throw new UserError('Vous ne pouvez pas vous retirer vous-même.');
    if (p.userId){
      const u = await getUser(p.userId);
      if (u.role === 'admin' && await adminCount() <= 1) throw new UserError('Impossible : il doit rester au moins un administrateur.');
    }
    const strip = (col: typeof schema.task.assignees | typeof schema.report.participants) =>
      sql`(select json_group_array(value) from json_each(${col}) where value != ${participantId})`;
    await db.batch([
      db.update(schema.task).set({ assignees: strip(schema.task.assignees) }).where(sql`exists (select 1 from json_each(${schema.task.assignees}) where value = ${participantId})`),
      db.update(schema.report).set({ participants: strip(schema.report.participants) }).where(sql`exists (select 1 from json_each(${schema.report.participants}) where value = ${participantId})`),
      db.delete(schema.participant).where(eq(schema.participant.id, participantId)),
      ...(p.userId ? [db.delete(schema.user).where(eq(schema.user.id, p.userId))] : []),
    ]);
    return `${p.name} retiré(e) du projet.`;
  });
}

// Relier un compte orphelin à un participant (ex. l'administrateur créé au démarrage)
export async function linkAccount(userId: string, participantId: string): Promise<AdminResult> {
  return run(async () => {
    const [p] = await db.select().from(schema.participant).where(eq(schema.participant.id, participantId));
    if (!p) throw new UserError('Participant introuvable.');
    if (p.userId) throw new UserError(`${p.name} a déjà un compte.`);
    const u = await getUser(userId);
    await db.batch([
      db.update(schema.participant).set({ userId }).where(eq(schema.participant.id, participantId)),
      db.update(schema.user).set({ name: p.name }).where(eq(schema.user.id, userId)),
    ]);
    return `Compte ${u.email} relié à ${p.name}.`;
  });
}

export async function recentActivity(){ await requireAdmin(); return db.select({ id: schema.task.id, title: schema.task.title, by: schema.task.updatedBy, at: schema.task.updatedAt }).from(schema.task).orderBy(desc(schema.task.updatedAt)).limit(15); }
