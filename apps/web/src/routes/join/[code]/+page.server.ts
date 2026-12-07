import { fail, redirect } from '@sveltejs/kit';
import { limit } from '#lib/server/api.ts';
import { and, asc, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { user, workshopMember } from '#lib/server/db/schema.ts';
import { courseById, summarize } from '#lib/server/catalog.ts';
import { stats } from '#lib/server/progress.ts';
import { track } from '#lib/server/events.ts';
import { hasEnded, isMember, seatsTaken, takeSeat, workshopByCode } from '#lib/server/workshop.ts';
import { formatCode, isCode } from '#lib/workshop.ts';

// Where the course page's Continue leads: the exercise left open last, else the first unsolved.
async function nextIn(courseId: string, userId: string) {
	const c = courseById(courseId);
	return c ? summarize(c, (await stats(userId)).progress).next : null;
}

// Ended before its start: the trainer canceled it. The console says "Canceled" too.
const over = (w: { endedAt: Date | null; startsAt: Date }) =>
	w.endedAt && w.endedAt < w.startsAt
		? 'Your trainer canceled this workshop.'
		: 'This workshop has ended.';

export const load = async ({ params, locals }) => {
	const code = formatCode(params.code);
	if (code !== params.code) redirect(308, `/join/${code}`);
	const w = isCode(code) ? await workshopByCode(code) : null;
	if (!w) return { code, state: 'unknown' as const, workshop: null, me: null };

	const me = locals.user ?? null;
	const [taken, member, trainers] = await Promise.all([
		seatsTaken(w.id),
		me ? isMember(w.id, me.id) : false,
		// The instructors: the creator under Teach, or the trainers an admin assigned.
		db
			.select({ id: user.id, name: user.name })
			.from(workshopMember)
			.innerJoin(user, eq(user.id, workshopMember.userId))
			.where(and(eq(workshopMember.workshopId, w.id), eq(workshopMember.role, 'instructor')))
			.orderBy(asc(workshopMember.joinedAt))
	]);
	const course = courseById(w.courseId);
	const next = member && me ? await nextIn(w.courseId, me.id) : null;
	// Trainers are members too, but their place is the console, not the waiting room.
	const trainer = !!me && trainers.some((t) => t.id === me.id);
	const state = trainer
		? ('trainer' as const)
		: hasEnded(w)
			? ('ended' as const)
			: member
				? ('member' as const)
				: taken >= w.seats
					? ('full' as const)
					: ('open' as const);
	return {
		code,
		state,
		member,
		me: me && { name: me.name, verified: me.emailVerified },
		workshop: {
			console: trainer ? `/app/teach/${w.id}` : null,
			over: over(w),
			title: w.title,
			trainer: trainers.map((t) => t.name).join(', '),
			course: course?.title ?? '',
			startsAt: w.startsAt.getTime(),
			endsAt: w.endsAt.getTime(),
			seats: w.seats,
			taken,
			// The agenda is for participants only.
			agenda: member ? (course?.exercises ?? []).map((e) => e.title) : [],
			first: next,
			resume: !!next && next !== course?.exercises[0]?.id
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
		limit(u.id, 'join', 10);
		const w = await workshopByCode(code);
		if (!w)
			return fail(404, { error: 'No workshop with this code. Check it with your trainer.' });
		if (hasEnded(w)) return fail(410, { error: over(w) });
		if (!(await isMember(w.id, u.id))) {
			const seat = await takeSeat(w, u.id);
			if (seat === 'ended') return fail(410, { error: over(w) });
			if (seat === 'full')
				return fail(409, {
					error: `This workshop is full (${w.seats} of ${w.seats}). Tell your trainer.`
				});
			await track('workshop_join', u.id, { workshop: w.id });
		}
		// Started already: straight to the next exercise, as the join page's button. Otherwise the waiting room.
		const next = await nextIn(w.courseId, u.id);
		if (next && w.startsAt.getTime() <= Date.now()) redirect(303, `/app/learn/${next}`);
		redirect(303, `/join/${code}`);
	}
};
