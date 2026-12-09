import { recentActivity, stats } from '#lib/server/progress.ts';
import { labStatus } from '#lib/server/lab.ts';
import { mayTeach } from '#lib/server/workshop.ts';
import { paymentFailed } from '#lib/server/billing.ts';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { member, userPref } from '#lib/server/db/schema.ts';
import { highlights, unseenCount } from '#lib/server/highlights.ts';

export const load = async ({ locals, depends }) => {
	// Opening "What's new" or dismissing its card reloads this.
	depends('app:whats-new');
	const u = locals.user!;
	const [s, lab, teach, unpaid, admin, [pref]] = await Promise.all([
		stats(u.id),
		labStatus(u.id),
		mayTeach(u),
		paymentFailed(u.id),
		db
			.select({ id: member.id })
			.from(member)
			.where(and(eq(member.userId, u.id), inArray(member.role, ['owner', 'admin'])))
			.limit(1),
		db.select({ seen: userPref.whatsNewSeen }).from(userPref).where(eq(userPref.userId, u.id))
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
		planName: lab.plan.name,
		planId: lab.plan.id,
		lab,
		// A running lab holds the exercise started last.
		labExercise: lab.env ? ((await recentActivity(u.id, 1))[0]?.exerciseId ?? null) : null,
		teach,
		paymentFailed: unpaid,
		// Only team owners and admins see Team; Billing links everyone else to start one.
		teamAdmin: admin.length > 0,
		whatsNew: {
			items: highlights.slice(0, 8),
			unseen: unseenCount(highlights, pref?.seen ?? null, new Date(u.createdAt))
		}
	};
};
