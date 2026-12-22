import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { getProjectData } from '@/lib/data';
import { requirePageUser } from '@/lib/session';
import { RoadmapApp } from '@/components/roadmap/RoadmapApp';

export default async function Home(){
  const s = await requirePageUser();
  const [data, [part]] = await Promise.all([
    getProjectData(),
    db.select({ name: schema.participant.name }).from(schema.participant).where(eq(schema.participant.userId, s.user.id)),
  ]);
  const me = { id: s.user.id, name: s.user.name, email: s.user.email, role: s.user.role || 'user', participant: part?.name };
  return <RoadmapApp initial={data} me={me} />;
}
