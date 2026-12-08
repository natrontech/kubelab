import { fail } from '@sveltejs/kit';
import { asc, eq, gt, ne, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { poolReservation, vm, workshop } from '#lib/server/db/schema.ts';
import { FAILED_START, labCap, labsPaused, requireAdmin } from '#lib/server/admin.ts';
import { labFlags, quarantinedVMs, runningLabs } from '#lib/server/fleet.ts';
import {
	dismissFlag,
	endQuarantine,
	quarantine,
	stopLab,
	suspend,
	type Outcome
} from '#lib/server/moderation.ts';
import { poolMinimums, refused, setPoolMinimum } from '#lib/server/admin-act.ts';

const ms = (d: Date | null) => d?.getTime() ?? null;

// Running labs name their learner, so admins can act on abuse (ADR 0004). The page reloads
// this every 10 s through depends; /admin/fleet/labs.json serves the same labs.
export const load = async ({ locals, depends }) => {
	requireAdmin(locals);
	depends('admin:fleet');
	const now = new Date();
	const [labs, quarantined, flags, vms, reservations, failures, kill] = await Promise.all([
		runningLabs(),
		quarantinedVMs(),
		labFlags(),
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
				updatedAt: vm.updatedAt,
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
	const minimums = await poolMinimums();
	return {
		at: now.getTime(),
		labs,
		quarantined,
		flags,
		cap: labCap(),
		kill,
		minimums,
		vms: vms.map((v) => ({
			...v,
			createdAt: ms(v.createdAt)!,
			paidUntil: ms(v.paidUntil)!,
			lastSeenAt: ms(v.lastSeenAt),
			updatedAt: ms(v.updatedAt)!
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

const result = (r: Outcome) => ('error' in r ? fail(r.status, { error: r.error }) : r);
const field = async (request: Request, name: string) =>
	String((await request.formData()).get(name) ?? '').slice(0, 100);

// The same actions as /admin/fleet/actions.json. The page asks before it posts.
export const actions = {
	stop: async ({ locals, request }) =>
		result(await stopLab(requireAdmin(locals), await field(request, 'user'))),
	suspend: async ({ locals, request }) =>
		result(await suspend(requireAdmin(locals), await field(request, 'user'), request.headers)),
	quarantine: async ({ locals, request }) =>
		result(await quarantine(requireAdmin(locals), await field(request, 'env'))),
	endQuarantine: async ({ locals, request }) =>
		result(await endQuarantine(requireAdmin(locals), await field(request, 'vm'))),
	dismissFlag: async ({ locals, request }) =>
		result(await dismissFlag(requireAdmin(locals), await field(request, 'flag'))),
	// Claude sets warm minimums (pool_scale in the admin MCP); an admin can drop one here.
	resetMinimum: async ({ locals, request }) => {
		const size = await field(request, 'size');
		try {
			await setPoolMinimum(requireAdmin(locals).id, size, undefined);
		} catch (e) {
			return refused(e);
		}
		return { done: `${size}: back to the default warm minimum.` };
	}
};
