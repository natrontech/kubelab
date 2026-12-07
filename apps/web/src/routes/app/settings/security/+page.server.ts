import { fail } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, asc, desc, eq, gt, isNull } from 'drizzle-orm';
import { device } from '#lib/device.ts';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { passkey, session } from '#lib/server/db/schema.ts';

export const load = async ({ locals, url }) => {
	const u = locals.user!;
	const [passkeys, sessions] = await Promise.all([
		db
			.select({ id: passkey.id, name: passkey.name, createdAt: passkey.createdAt })
			.from(passkey)
			.where(eq(passkey.userId, u.id))
			.orderBy(asc(passkey.createdAt)),
		// Support's impersonation sessions are support's record, as in the export.
		db
			.select({
				id: session.id,
				userAgent: session.userAgent,
				createdAt: session.createdAt,
				updatedAt: session.updatedAt
			})
			.from(session)
			.where(
				and(
					eq(session.userId, u.id),
					gt(session.expiresAt, new Date()),
					isNull(session.impersonatedBy)
				)
			)
			.orderBy(desc(session.updatedAt))
	]);
	// This device first, then the latest. Sessions live a week, so an account that signs
	// in often (a shared demo, a script) would otherwise list hundreds.
	const list = sessions
		.map((s) => ({
			device: device(s.userAgent),
			since: s.createdAt,
			active: s.updatedAt,
			current: s.id === locals.session!.id
		}))
		.sort((a, b) => Number(b.current) - Number(a.current));
	return {
		passkeys,
		sessions: list.slice(0, 10),
		moreSessions: Math.max(0, list.length - 10),
		// Support looks, it cannot sign the learner out (hooks refuse the POST).
		impersonating: !!locals.session!.impersonatedBy,
		admin: u.role === 'admin',
		adminRequired: url.searchParams.get('required') === 'admin' && u.role === 'admin'
	};
};

export const actions = {
	// A device left signed in somewhere.
	signOutOthers: async ({ request }) => {
		try {
			await auth.api.revokeOtherSessions({ headers: request.headers });
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			return fail(400, {
				sessions: { error: 'That did not work. Sign in again and retry.' }
			});
		}
		return { sessions: { error: '' } };
	}
};
