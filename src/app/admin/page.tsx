import { requirePageAdmin } from '@/lib/session';
import { getRows } from './actions';
import { AdminClient } from './AdminClient';

export default async function Page(){
  const s = await requirePageAdmin();
  const res = await getRows();
  return <AdminClient initial={res.ok ? res.rows : []} meId={s.user.id} meName={s.user.name} />;
}
