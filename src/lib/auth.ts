import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin, twoFactor } from 'better-auth/plugins';
import { nextCookies } from 'better-auth/next-js';
import { db, schema } from '@/db';
import { sendInvitationEmail, sendResetPasswordEmail } from './email';

export const APP_NAME = 'Suivi de projet G2S';
const baseURL = process.env.BETTER_AUTH_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');

export const auth = betterAuth({
  appName: APP_NAME,
  baseURL,
  database: drizzleAdapter(db, {
    provider: 'sqlite',
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification, twoFactor: schema.twoFactor },
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,                       // comptes créés uniquement par un administrateur
    minPasswordLength: 10,
    resetPasswordTokenExpiresIn: 48 * 3600,    // le lien sert aussi d'invitation
    revokeSessionsOnPasswordReset: true,
    // Même lien pour l'invitation et le changement de mot de passe ; le texte dépend de l'état du compte
    sendResetPassword: async ({ user, url }) => {
      const u = user as typeof user & { twoFactorEnabled?: boolean };
      if (u.twoFactorEnabled) await sendResetPasswordEmail(user.email, user.name, url);
      else await sendInvitationEmail(user.email, user.name, url);
    },
  },
  session: { expiresIn: 7 * 24 * 3600, updateAge: 24 * 3600 },
  rateLimit: { enabled: true },
  plugins: [
    twoFactor({ issuer: APP_NAME }),
    admin({ defaultRole: 'user', adminRoles: ['admin'] }),
    nextCookies(),   // doit rester le dernier plugin
  ],
});

export type Session = typeof auth.$Infer.Session;
