import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import { DATABASE_URL } from '$app/env/private';

if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');

// Idle connections close after 20 s. Without it every pool kept its connections forever, and a
// dev server opens a new pool on each reload of this module: one held 45 of the 100 local slots.
const client = postgres(DATABASE_URL, { idle_timeout: 20 });

export const db = drizzle(client, { schema });

/**
 * Runs a background job only where no other process runs it: a rollout briefly runs two web
 * pods, and a slow run can still be going when the next timer fires. Skips (undefined) if so.
 */
export const alone = <T>(job: string, run: () => Promise<T>) =>
	db.transaction(async (tx) => {
		const [r] = (await tx.execute(
			sql`select pg_try_advisory_xact_lock(hashtext(${'job:' + job})) as ok`
		)) as unknown as { ok: boolean }[];
		return r.ok ? run() : undefined;
	});
