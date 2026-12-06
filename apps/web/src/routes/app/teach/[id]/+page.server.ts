import { fail } from '@sveltejs/kit';
import { and, eq, gt } from 'drizzle-orm';
import { ORIGIN } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { helpRequest, poolReservation, workshop, workshopMember } from '#lib/server/db/schema.ts';
import { requireUser } from '#lib/server/api.ts';
import { track } from '#lib/server/events.ts';
import { planFor, stopEnv } from '#lib/server/lab.ts';
import { consoleData, hasEnded, managedWorkshop } from '#lib/server/workshop.ts';

/**
 * The learner's lab runs on the workshop plan (planFor in lab.ts), from a day before the start.
 * A lab on their own plan is theirs: removing them or ending the workshop leaves it running.
 */
const onWorkshopPlan = async (w: { startsAt: Date }, userId: string) =>
	w.startsAt.getTime() - 86_400_000 < Date.now() && (await planFor(userId)).source === 'workshop';

export const load = async ({ params, locals }) => {
	const w = await managedWorkshop(locals.user!, params.id);
	const origin = new URL(ORIGIN);
	return {
		live: await consoleData(w),
		joinUrl: `${origin.origin}/join/${w.code}`,
		joinHost: `${origin.host}/join`
	};
};

export const actions = {
	broadcast: async (event) => {
		const u = requireUser(event);
		const w = await managedWorkshop(u, event.params.id);
		if (hasEnded(w)) return fail(409, { error: 'This workshop has ended.' });
		const f = await event.request.formData();
		const text = f.has('clear') ? '' : String(f.get('message') ?? '').trim();
		if (text.length > 280)
			return fail(400, { error: 'Keep the message under 280 characters.' });
		await db
			.update(workshop)
			.set({ broadcast: text || null, broadcastAt: text ? new Date() : null })
			.where(eq(workshop.id, w.id));
		await track('workshop_broadcast', u.id, { workshop: w.id, cleared: !text });
		return { sent: text ? 'Sent to every participant.' : 'Broadcast cleared.' };
	},

	resolve: async (event) => {
		const u = requireUser(event);
		const w = await managedWorkshop(u, event.params.id);
		const id = String((await event.request.formData()).get('id') ?? '');
		if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(400, { error: 'Unknown request.' });
		await db
			.update(helpRequest)
			.set({ status: 'resolved', resolvedBy: u.id, resolvedAt: new Date() })
			.where(and(eq(helpRequest.id, id), eq(helpRequest.workshopId, w.id)));
		return { resolved: id };
	},

	/** Frees the seat of a wrong account, a duplicate or someone who left. They may join again. */
	remove: async (event) => {
		const u = requireUser(event);
		const w = await managedWorkshop(u, event.params.id);
		if (hasEnded(w)) return fail(409, { error: 'This workshop has ended.' });
		const id = String((await event.request.formData()).get('user') ?? '');
		const stop = await onWorkshopPlan(w, id);
		const [gone] = await db
			.delete(workshopMember)
			.where(
				and(
					eq(workshopMember.workshopId, w.id),
					eq(workshopMember.userId, id),
					eq(workshopMember.role, 'learner')
				)
			)
			.returning({ userId: workshopMember.userId });
		if (!gone) return fail(404, { error: 'This participant has already left.' });
		await db
			.delete(helpRequest)
			.where(
				and(
					eq(helpRequest.workshopId, w.id),
					eq(helpRequest.userId, id),
					eq(helpRequest.status, 'open')
				)
			);
		if (stop) await stopEnv(id);
		await track('workshop_remove', u.id, { workshop: w.id });
		return { sent: 'Participant removed. Their seat is free.' };
	},

	end: async (event) => {
		const u = requireUser(event);
		const w = await managedWorkshop(u, event.params.id);
		// After the end, members may run labs of their own: stopping them is not ours.
		if (hasEnded(w)) return fail(409, { error: 'This workshop has already ended.' });
		const now = new Date();
		// Read before the end: afterwards planFor no longer sees this workshop.
		const members = await db
			.select({ userId: workshopMember.userId })
			.from(workshopMember)
			.where(and(eq(workshopMember.workshopId, w.id), eq(workshopMember.role, 'learner')));
		const stop = (
			await Promise.all(
				members.map(async (m) => ((await onWorkshopPlan(w, m.userId)) ? m.userId : null))
			)
		).filter((id) => id !== null);
		await db.update(workshop).set({ endedAt: now }).where(eq(workshop.id, w.id));
		// Release the warm pool, then stop every participant lab.
		await db
			.update(poolReservation)
			.set({ endsAt: now })
			.where(and(eq(poolReservation.workshopId, w.id), gt(poolReservation.endsAt, now)));
		await Promise.all(stop.map(stopEnv));
		await track('workshop_end', u.id, { workshop: w.id, participants: members.length });
		return { ended: true };
	}
};
