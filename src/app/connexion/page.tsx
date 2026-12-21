import { LoginForm } from './LoginForm';

export default async function Page({ searchParams }: { searchParams: Promise<{ etape?: string; erreur?: string }> }){
  const sp = await searchParams;
  return <main className="authpage"><LoginForm step={sp.etape === 'code' ? 'code' : 'password'} error={sp.erreur === 'desactive' ? 'Ce compte est désactivé. Contactez un administrateur.' : ''} /></main>;
}
