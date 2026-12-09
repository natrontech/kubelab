import { error } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { certificate } from '#lib/server/db/schema.ts';
import { courseById, following, mayOpen, md, summarize } from '#lib/server/catalog.ts';
import { exams } from '#lib/exams.ts';
import { issueMissingCertificates, stats } from '#lib/server/progress.ts';
import { planFor } from '#lib/server/lab.ts';
import { certShort } from '#lib/badge.ts';
import { track } from '#lib/server/events.ts';
import { decks, selfStudy } from '#lib/slides/decks.ts';

export const load = async ({ params, locals }) => {
	const c = courseById(params.id);
	const u = locals.user!;
	if (!c || !(await mayOpen(u.id, c.id))) error(404, 'This course does not exist.');
	await issueMissingCertificates(u.id); // finished on Free, upgraded since
	const [s, { plan }, [cert], next] = await Promise.all([
		stats(u.id),
		planFor(u.id),
		db
			.select({ id: certificate.id, name: certificate.name, issuedAt: certificate.issuedAt })
			.from(certificate)
			.where(and(eq(certificate.userId, u.id), eq(certificate.courseId, c.id))),
		following(u.id, c.id),
		track('course_open', u.id, { course: c.id })
	]);
	const exam = exams.find((e) => c.track && e.track === c.track);
	return {
		course: summarize(c, s.progress),
		locked: !plan.allCourses && c.level !== 'beginner',
		// A locked course still opens its first exercise (opens() in plans.ts).
		taster: !plan.allCourses && c.level !== 'beginner' ? (c.exercises[0]?.id ?? null) : null,
		// What comes after this course: the next courses on the path and its track's exam.
		following: next,
		practice: exam ? { id: exam.id, title: exam.title } : null,
		// Courses without a certificate get no preview.
		hasCertificate: c.certificate,
		certificates: plan.certificates,
		certificate: cert
			? { ...cert, short: certShort(cert.id), issuedAt: cert.issuedAt.toISOString() }
			: null,
		modules: c.modules.map((m) => ({
			id: m.id,
			title: m.title,
			intro: m.intro ? md(m.intro) : '',
			// Concept cards before the exercises, for chapters written for self-study.
			concepts: selfStudy.has(m.id) ? decks[m.id].length : 0,
			exercises: m.exercises.map((e) => {
				const p = s.progress.get(e.id);
				return {
					id: e.id,
					title: e.title,
					difficulty: e.difficulty,
					minutes: e.minutes,
					xp: e.xp,
					status: (p?.completedAt ? 'done' : p ? 'started' : 'new') as
						'done' | 'started' | 'new'
				};
			})
		}))
	};
};
