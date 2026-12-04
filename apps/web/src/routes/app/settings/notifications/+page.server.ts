import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { userPref } from '#lib/server/db/schema.ts';

export const load = async ({ locals }) => {
	const [p] = await db
		.select({
			streakMail: userPref.streakMail,
			productMail: userPref.productMail,
			workshopMail: userPref.workshopMail
		})
		.from(userPref)
		.where(eq(userPref.userId, locals.user!.id));
	// Same defaults as the schema.
	return { prefs: p ?? { streakMail: true, productMail: false, workshopMail: true } };
};

export const actions = {
	default: async ({ request, locals }) => {
		const f = await request.formData();
		const prefs = {
			streakMail: f.has('streakMail'),
			productMail: f.has('productMail'),
			workshopMail: f.has('workshopMail')
		};
		await db
			.insert(userPref)
			.values({ userId: locals.user!.id, ...prefs })
			.onConflictDoUpdate({
				target: userPref.userId,
				set: { ...prefs, updatedAt: new Date() }
			});
		return { saved: true };
	}
};
