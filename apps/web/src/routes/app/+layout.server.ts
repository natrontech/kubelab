import { stats } from '#lib/server/progress.ts';
import { planFor } from '#lib/server/lab.ts';

export const load = async ({ locals }) => {
	const u = locals.user!;
	const [s, { plan }] = await Promise.all([stats(u.id), planFor(u.id)]);
	return {
		me: {
			name: u.name,
			email: u.email,
			image: u.image ?? null,
			role: u.role ?? 'user',
			verified: u.emailVerified
		},
		xp: s.xp,
		level: s.level,
		streak: s.streak,
		planName: plan.name,
		planId: plan.id
	};
};
