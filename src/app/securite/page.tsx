import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { SecurityClient } from './SecurityClient';

// Accessible sans 2FA : c'est ici qu'on la configure à la première connexion
export default async function Page(){
  const s = await getSession();
  if (!s) redirect('/connexion');
  if (s.user.banned) redirect('/connexion?erreur=desactive');
  return <main className="authpage"><SecurityClient name={s.user.name} email={s.user.email} enabled={!!s.user.twoFactorEnabled} /></main>;
}
