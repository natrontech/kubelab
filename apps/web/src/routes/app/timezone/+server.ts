import { error } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { userPref } from '#lib/server/db/schema.ts';
import { validZone } from '#lib/server/progress.ts';

// The app posts the browser's time zone on each load. It only fills in a learner who has no
// zone yet: a zone chosen in Settings, Profile stays. Streaks and reminder mails follow it.
// ponytail: a pref row made by Settings, Notifications first keeps UTC, until Profile changes it.
export const POST = async ({ locals, request }) => {
	const timezone = (await request.text()).slice(0, 100);
	if (!validZone(timezone)) error(400, 'Unknown time zone');
	await db.insert(userPref).values({ userId: locals.user!.id, timezone }).onConflictDoNothing();
	return new Response(null, { status: 204 });
};
