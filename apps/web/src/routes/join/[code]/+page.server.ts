import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import { courseById } from '#lib/server/catalog.ts';
import { track } from '#lib/server/events.ts';
import { hasEnded, isMember, seatsTaken, takeSeat, workshopByCode } from '#lib/server/workshop.ts';
import { formatCode, isCode } from '#lib/workshop.ts';

export const load = async ({ params, locals }) => {
	const code = formatCode(params.code);
	if (code !== params.code) redirect(308, `/join/${code}`);
	const w = isCode(code) ? await workshopByCode(code) : null;
	if (!w) return { code, state: 'unknown' as const, workshop: null, me: null };

	const me = locals.user ?? null;
	const [taken, member, [owner]] = await Promise.all([
		seatsTaken(w.id),
		me ? isMember(w.id, me.id) : false,
		db.select({ name: user.name }).from(user).where(eq(user.id, w.ownerId))
	]);
	const course = courseById(w.courseId);
	const state = hasEnded(w)
		? ('ended' as const)
		: member
			? ('member' as const)
			: taken >= w.seats
				? ('full' as const)
				: ('open' as const);
	return {
		code,
		state,
		me: me && { name: me.name, verified: me.emailVerified },
		workshop: {
			title: w.title,
			trainer: owner?.name ?? '',
			course: course?.title ?? '',
			startsAt: w.startsAt.getTime(),
			endsAt: w.endsAt.getTime(),
			seats: w.seats,
			taken,
			// The agenda is for participants only.
			agenda: member ? (course?.exercises ?? []).map((e) => e.title) : [],
			first: member ? (course?.exercises[0]?.id ?? null) : null
		}
	};
};

export const actions = {
	default: async ({ params, locals }) => {
		const code = formatCode(params.code);
		const u = locals.user;
		if (!u) redirect(303, `/login?next=${encodeURIComponent(`/join/${code}`)}`);
		if (u.banned) return fail(403, { error: 'This account is suspended.' });
		if (!u.emailVerified)
			return fail(403, { error: 'Confirm your email first. Check your inbox for the link.' });
		const w = await workshopByCode(code);
		if (!w)
			return fail(404, { error: 'No workshop with this code. Check it with your trainer.' });
		if (hasEnded(w)) return fail(410, { error: 'This workshop has ended.' });
		if (!(await isMember(w.id, u.id))) {
			if (!(await takeSeat(w, u.id)))
				return fail(409, {
					error: `This workshop is full (${w.seats} of ${w.seats}). Ask your trainer to add a seat.`
				});
			await track('workshop_join', u.id, { workshop: w.id });
		}
		// Started already: straight to the first exercise. Otherwise the waiting room.
		const first = courseById(w.courseId)?.exercises[0]?.id;
		if (first && w.startsAt.getTime() <= Date.now()) redirect(303, `/app/learn/${first}`);
		redirect(303, `/join/${code}`);
	}
};
