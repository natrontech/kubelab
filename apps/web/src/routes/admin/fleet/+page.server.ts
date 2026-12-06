import { asc, gt, ne, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { poolReservation, vm } from '#lib/server/db/schema.ts';
import { FAILED_START, labCap, labsPaused, requireAdmin } from '#lib/server/admin.ts';

const ms = (d: Date | null) => d?.getTime() ?? null;

// Machines and reservations only; no learner data on this page.
export const load = async ({ locals }) => {
	requireAdmin(locals);
	const now = new Date();
	const [vms, reservations, failures, kill] = await Promise.all([
		db
			.select({
				id: vm.id,
				provider: vm.provider,
				size: vm.size,
				state: vm.state,
				claimed: sql<boolean>`${vm.envId} is not null`,
				createdAt: vm.createdAt,
				paidUntil: vm.paidUntil,
				lastSeenAt: vm.lastSeenAt,
				error: vm.error
			})
			.from(vm)
			.where(ne(vm.state, 'deleted'))
			.orderBy(asc(vm.size), asc(vm.createdAt)),
		db
			.select()
			.from(poolReservation)
			.where(gt(poolReservation.endsAt, now))
			.orderBy(asc(poolReservation.startsAt)),
		db.execute<{ error: string; n: number; last: number }>(sql`
			select coalesce(error, 'No error message') as error, count(*)::int as n,
				(extract(epoch from max(updated_at)) * 1000)::float8 as last
			from environment where ${FAILED_START} and updated_at > now() - interval '24 hours'
			group by 1 order by 3 desc limit 20`),
		labsPaused()
	]);
	return {
		cap: labCap(),
		kill,
		vms: vms.map((v) => ({
			...v,
			createdAt: ms(v.createdAt)!,
			paidUntil: ms(v.paidUntil)!,
			lastSeenAt: ms(v.lastSeenAt)
		})),
		reservations: reservations.map((r) => ({
			id: r.id,
			size: r.size,
			count: r.count,
			startsAt: ms(r.startsAt)!,
			endsAt: ms(r.endsAt)!
		})),
		failures: failures.map((f) => ({ ...f }))
	};
};
