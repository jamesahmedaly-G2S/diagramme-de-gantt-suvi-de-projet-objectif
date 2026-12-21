import { ResetForm } from './ResetForm';

// Arrivée depuis le lien de l'e-mail (invitation ou changement de mot de passe)
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }){
  const sp = await searchParams;
  return <main className="authpage"><ResetForm token={sp.token || ''} invalid={!!sp.error || !sp.token} /></main>;
}
