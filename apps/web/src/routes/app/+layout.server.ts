import { stats } from '#lib/server/progress.ts';
import { planFor } from '#lib/server/lab.ts';
import { mayTeach } from '#lib/server/workshop.ts';
import { paymentFailed } from '#lib/server/billing.ts';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { member } from '#lib/server/db/schema.ts';

export const load = async ({ locals }) => {
	const u = locals.user!;
	const [s, { plan }, teach, unpaid, admin] = await Promise.all([
		stats(u.id),
		planFor(u.id),
		mayTeach(u),
		paymentFailed(u.id),
		db
			.select({ id: member.id })
			.from(member)
			.where(and(eq(member.userId, u.id), inArray(member.role, ['owner', 'admin'])))
			.limit(1)
	]);
	return {
		me: {
			name: u.name,
			email: u.email,
			image: u.image ?? null,
			role: u.role ?? 'user',
			verified: u.emailVerified,
			// The language the learner signed up in (ADR 0013); the app follows it where translated.
			locale: u.locale === 'de' ? ('de' as const) : ('en' as const)
		},
		xp: s.xp,
		level: s.level,
		streak: s.streak,
		planName: plan.name,
		planId: plan.id,
		teach,
		paymentFailed: unpaid,
		// Only team owners and admins see Team; Billing links everyone else to start one.
		teamAdmin: admin.length > 0
	};
};
