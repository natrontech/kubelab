import { fail, redirect } from '@sveltejs/kit';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { audit } from '#lib/server/events.ts';
import {
	insertWorkshop,
	MAX_SEATS,
	readWorkshopForm,
	teachable,
	withCode
} from '#lib/server/workshop.ts';

// Public courses only: the workshop has no organization, so an org's private pack
// would open to another customer's participants.
const courses = () => teachable({ admin: false, orgIds: [] });

const trainers = () =>
	db
		.select({ id: user.id, name: user.name, email: user.email })
		.from(user)
		.where(and(eq(user.role, 'trainer'), sql`${user.banned} is not true`))
		.orderBy(asc(user.name));

export const load = async ({ locals }) => {
	requireAdmin(locals);
	return {
		courses: courses().map((c) => ({ id: c.id, title: c.title })),
		trainers: await trainers(),
		maxSeats: MAX_SEATS
	};
};

export const actions = {
	// Natron runs these for customers and bills them outside KubeLab: no Team plan,
	// no organization, so clampWorkshops never touches them. MAX_SEATS bounds warm VMs.
	create: async ({ locals, request }) => {
		const me = requireAdmin(locals);
		const f = await request.formData();
		const r = readWorkshopForm(f, courses(), MAX_SEATS);
		if ('error' in r) return r.error;
		const ids = [...new Set(f.getAll('trainer').map(String))].slice(0, 20);
		const found = ids.length
			? await db
					.select({ id: user.id })
					.from(user)
					.where(
						and(
							inArray(user.id, ids),
							eq(user.role, 'trainer'),
							sql`${user.banned} is not true`
						)
					)
			: [];
		if (!ids.length || found.length !== ids.length)
			return fail(400, {
				...r.values,
				field: 'trainer',
				error: 'Pick at least one trainer.'
			});
		const id = await withCode(() =>
			db.transaction((tx) =>
				insertWorkshop(tx, {
					ownerId: me.id,
					organizationId: null,
					title: r.title,
					courseId: r.courseId,
					seats: r.seats,
					startsAt: r.startsAt,
					endsAt: r.endsAt,
					instructors: ids
				})
			)
		);
		if (!id)
			return fail(400, {
				...r.values,
				field: 'title',
				error: 'Could not create the workshop. Try again.'
			});
		await audit('admin_workshop_create', me.id, {
			workshop: id,
			seats: r.seats,
			trainers: ids.length
		});
		redirect(303, `/app/teach/${id}`);
	}
};
