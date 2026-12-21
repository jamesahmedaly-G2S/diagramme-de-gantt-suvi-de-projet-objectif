import 'server-only';
import { randomBytes, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { auth } from './auth';

// Crée un compte (mot de passe aléatoire inutilisable) ; la personne choisit le sien via le lien d'invitation
export async function createAccount(email: string, name: string, role: 'user' | 'admin' = 'user'){
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser({ email: email.toLowerCase(), name, emailVerified: true, role }, { method: 'admin' });
  await ctx.internalAdapter.linkAccount({
    userId: user.id, providerId: 'credential', accountId: user.id,
    password: await ctx.password.hash(randomBytes(32).toString('base64url')),
  });
  return user;
}

// Envoie le lien « choisir un mot de passe » (invitation si la 2FA n'est pas encore configurée, sinon changement de mot de passe)
export async function sendPasswordLink(email: string){
  await auth.api.requestPasswordReset({ body: { email, redirectTo: '/reinitialiser' } });
}

export async function findUserByEmail(email: string){
  const [u] = await db.select().from(schema.user).where(eq(schema.user.email, email.toLowerCase()));
  return u;
}

export const newId = () => randomUUID();
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
