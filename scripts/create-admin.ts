// Crée le premier administrateur et lui envoie son invitation (lien affiché dans la console si Resend n'est pas configuré).
// Usage : npm run admin:create -- --email prenom.nom@exemple.fr --name "Prénom"
// --name : nom du participant existant à relier au compte (ex. James) ; sinon un participant est créé.
import { config } from 'dotenv';
config({ path: '.env.local' }); config();
import { randomBytes, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { db, schema } from '../src/db';
import { auth } from '../src/lib/auth';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const email = arg('--email')?.trim().toLowerCase();
const name = arg('--name')?.trim();

async function main(){
  if (!email || !name) throw new Error('Usage : npm run admin:create -- --email adresse@exemple.fr --name "Nom du participant"');
  const ctx = await auth.$context;
  let [u] = await db.select().from(schema.user).where(eq(schema.user.email, email));
  if (u){
    await db.update(schema.user).set({ role: 'admin', banned: false }).where(eq(schema.user.id, u.id));
    console.log(`Compte existant ${email} : passé administrateur.`);
  } else {
    const created = await ctx.internalAdapter.createUser({ email, name, emailVerified: true, role: 'admin' }, { method: 'admin' });
    await ctx.internalAdapter.linkAccount({ userId: created.id, providerId: 'credential', accountId: created.id,
      password: await ctx.password.hash(randomBytes(32).toString('base64url')) });
    [u] = await db.select().from(schema.user).where(eq(schema.user.id, created.id));
    console.log(`Compte administrateur créé : ${email}`);
  }
  const [p] = await db.select().from(schema.participant).where(eq(schema.participant.name, name));
  if (p && p.userId && p.userId !== u.id) throw new Error(`Le participant ${name} est déjà relié à un autre compte.`);
  if (p) await db.update(schema.participant).set({ userId: u.id }).where(eq(schema.participant.id, p.id));
  else {
    const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${schema.participant.position}), -1)` }).from(schema.participant);
    await db.insert(schema.participant).values({ id: randomUUID(), name, userId: u.id, position: Number(max) + 1 });
  }
  await db.update(schema.user).set({ name }).where(eq(schema.user.id, u.id));
  await auth.api.requestPasswordReset({ body: { email, redirectTo: '/reinitialiser' } });
  console.log(`Relié au participant « ${name} ». Invitation envoyée : ouvrir le lien pour choisir le mot de passe, puis configurer la double authentification.`);
}
main().then(() => process.exit(0), e => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
