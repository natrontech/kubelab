import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';

// Plain for the kubelet's probes: a database blip must not take the pod out of
// rotation. ?db also asks Postgres, for the deploy's smoke check (500 if it fails).
export const GET = async ({ url }) => {
	if (url.searchParams.has('db')) await db.execute(sql`select 1`);
	return new Response('ok', { headers: { 'cache-control': 'no-store' } });
};
