import { asc, eq, gt, ne, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { poolReservation, vm, workshop } from '#lib/server/db/schema.ts';
import { FAILED_START, labCap, labsPaused, requireAdmin } from '#lib/server/admin.ts';
import { runningLabs } from '#lib/server/fleet.ts';

const ms = (d: Date | null) => d?.getTime() ?? null;

// Running labs name their learner, so admins can act on abuse (ADR 0004). The page reloads
// this every 10 s through depends; /admin/fleet/labs.json serves the same labs.
export const load = async ({ locals, depends }) => {
	requireAdmin(locals);
	depends('admin:fleet');
	const now = new Date();
	const [labs, vms, reservations, failures, kill] = await Promise.all([
		runningLabs(),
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
		// Named: two workshops at the same time looked like one reservation listed twice.
		db
			.select({
				id: poolReservation.id,
				size: poolReservation.size,
				count: poolReservation.count,
				startsAt: poolReservation.startsAt,
				endsAt: poolReservation.endsAt,
				title: workshop.title,
				code: workshop.code
			})
			.from(poolReservation)
			.leftJoin(workshop, eq(workshop.id, poolReservation.workshopId))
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
		at: now.getTime(),
		labs,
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
			endsAt: ms(r.endsAt)!,
			workshop: r.title && `${r.title} · ${r.code}`
		})),
		failures: failures.map((f) => ({ ...f }))
	};
};
