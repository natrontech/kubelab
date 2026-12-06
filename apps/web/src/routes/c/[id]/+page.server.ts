import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { ORIGIN } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { certificate } from '#lib/server/db/schema.ts';
import { courseById } from '#lib/server/catalog.ts';
import { ogImage } from '#lib/og.ts';
import { courseLook } from '#lib/course-look.ts';
import { certShort } from '#lib/badge.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const load = async ({ params, locals }) => {
	if (!UUID.test(params.id)) error(404, 'No certificate with this ID. Check the link.');
	const [c] = await db.select().from(certificate).where(eq(certificate.id, params.id));
	if (!c) error(404, 'No certificate with this ID. Check the link.');
	const course = courseById(c.courseId);
	return {
		cert: {
			id: c.id,
			short: certShort(c.id),
			name: c.name,
			issuedAt: c.issuedAt.toISOString(),
			revokedAt: c.revokedAt?.toISOString() ?? null,
			url: `${ORIGIN}/c/${c.id}`,
			badge: `${ORIGIN}/c/${c.id}/badge.svg`
		},
		course: {
			id: c.courseId,
			title: course?.title ?? c.courseId,
			exercises: c.exercises ?? course?.exercises.length ?? 0,
			track: course?.track ?? null,
			...courseLook(course?.icon, course?.color),
			// Shared links show the course's preview card. Private courses have none.
			image: course?.visibility === 'public' ? ogImage(`course-${c.courseId}`) : '/og.png',
			// Private and removed courses have no public page to link to.
			public: course?.visibility === 'public'
		},
		origin: ORIGIN,
		owner: locals.user?.id === c.userId
	};
};
