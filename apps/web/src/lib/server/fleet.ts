// Running labs for admins: who is on which VM, which exercise is open, how long is left.
// Activity is a timestamp only: nothing a learner typed, ran or opened beyond the exercise.
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { courseById, exerciseById } from '#lib/server/catalog.ts';
import type { Lab } from '#lib/fleet.ts';

const epoch = (col: string) => sql.raw(`(extract(epoch from e.${col}) * 1000)::float8 as ${col}`);

// ponytail: one query with correlated subqueries; the cap (LAB_MAX_VMS) bounds the rows.
export async function runningLabs(): Promise<Lab[]> {
	const rows = await db.execute<{
		env: string;
		state: string;
		size: string;
		user_id: string;
		name: string;
		email: string;
		banned: boolean | null;
		vm_id: string | null;
		vm_state: string | null;
		provider: string | null;
		ip: string | null;
		workshop_id: string | null;
		title: string | null;
		code: string | null;
		exercise: string | null;
		requested_at: number;
		ready_at: number | null;
		expires_at: number;
		last_activity_at: number;
		checks: number;
	}>(sql`
		select e.id as env, e.state, e.size, e.user_id, u.name, u.email, u.banned,
			v.id as vm_id, v.state as vm_state, v.provider, v.ip,
			w.id as workshop_id, w.title, w.code,
			(select ev.props->>'exercise' from event ev where ev.user_id = e.user_id
				and ev.name = 'exercise_start' and ev.created_at >= e.requested_at
				order by ev.created_at desc limit 1) as exercise,
			${epoch('requested_at')}, ${epoch('ready_at')}, ${epoch('expires_at')}, ${epoch('last_activity_at')},
			(select count(*) from check_run c where c.user_id = e.user_id and c.env_id = e.id)::int as checks
		from environment e
		join "user" u on u.id = e.user_id
		left join vm v on v.id = e.vm_id
		left join workshop w on w.id = e.workshop_id
		where e.state in ('requested', 'provisioning', 'ready', 'stopping')
		order by e.requested_at`);
	return rows.map((r) => {
		const ex = r.exercise ? exerciseById(r.exercise) : undefined;
		return {
			env: r.env,
			state: r.state,
			size: r.size,
			user: { id: r.user_id, name: r.name, email: r.email, banned: Boolean(r.banned) },
			vm: r.vm_id
				? { id: r.vm_id, state: r.vm_state!, provider: r.provider!, ip: r.ip }
				: null,
			workshop: r.workshop_id ? { id: r.workshop_id, title: r.title!, code: r.code! } : null,
			exercise: ex
				? {
						id: ex.id,
						title: ex.title,
						course: courseById(ex.courseId)?.title ?? ex.courseId
					}
				: null,
			requestedAt: r.requested_at,
			readyAt: r.ready_at,
			expiresAt: r.expires_at,
			lastActivityAt: r.last_activity_at,
			checks: r.checks
		};
	});
}
