'use client';
import { createAuthClient } from 'better-auth/react';
import { adminClient, twoFactorClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({
  plugins: [
    // Après le mot de passe, si la double authentification est active : étape du code
    twoFactorClient({ onTwoFactorRedirect: () => { window.location.href = '/connexion?etape=code'; } }),
    adminClient(),
  ],
});
