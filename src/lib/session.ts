import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from './auth';

export async function getSession(){
  return auth.api.getSession({ headers: await headers() });
}

// Pages : membre connecté, double authentification configurée, compte actif
export async function requirePageUser(){
  const s = await getSession();
  if (!s) redirect('/connexion');
  if (s.user.banned) redirect('/connexion?erreur=desactive');
  if (!s.user.twoFactorEnabled) redirect('/securite');
  return s;
}
export async function requirePageAdmin(){
  const s = await requirePageUser();
  if (s.user.role !== 'admin') redirect('/');
  return s;
}

// Actions serveur : même contrôle, mais en levant une erreur (pas de redirection)
export class AuthError extends Error {}
export async function requireUser(){
  const s = await getSession();
  if (!s || s.user.banned) throw new AuthError('Session expirée : reconnectez-vous.');
  if (!s.user.twoFactorEnabled) throw new AuthError('Configurez d\'abord la double authentification.');
  return s;
}
export async function requireAdmin(){
  const s = await requireUser();
  if (s.user.role !== 'admin') throw new AuthError('Action réservée aux administrateurs.');
  return s;
}
