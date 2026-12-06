import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { certificate, userPref } from '#lib/server/db/schema.ts';

// Only the IANA names the list offers. Intl also takes aliases and offsets such as `AET` or
// `+05:00`, which Postgres rejects or reads with the opposite sign (mail-jobs.ts, progress.ts).
const zones = new Set(Intl.supportedValuesOf('timeZone'));
const validZone = (tz: string) => tz === 'UTC' || zones.has(tz);

export const load = async ({ locals }) => {
	const [p] = await db
		.select({ timezone: userPref.timezone })
		.from(userPref)
		.where(eq(userPref.userId, locals.user!.id));
	const timezone = p?.timezone ?? 'UTC';
	const zones = Intl.supportedValuesOf('timeZone').filter((z) => z !== timezone);
	return { name: locals.user!.name, timezone, zones: [timezone, ...zones].sort() };
};

export const actions = {
	default: async ({ request, locals }) => {
		const f = await request.formData();
		const name = String(f.get('name') ?? '')
			.trim()
			.slice(0, 100);
		const timezone = String(f.get('timezone') ?? '');
		if (!name) return fail(400, { error: 'Enter your name.' });
		if (!validZone(timezone)) return fail(400, { error: 'Pick a time zone from the list.' });
		await auth.api.updateUser({ body: { name }, headers: request.headers });
		// The page promises the name on the certificates: issued ones follow.
		await db.update(certificate).set({ name }).where(eq(certificate.userId, locals.user!.id));
		await db
			.insert(userPref)
			.values({ userId: locals.user!.id, timezone })
			.onConflictDoUpdate({
				target: userPref.userId,
				set: { timezone, updatedAt: new Date() }
			});
		return { saved: true };
	}
};
