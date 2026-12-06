import { eq, sql } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { requireUser } from '#lib/server/api.ts';
import { db } from '#lib/server/db/index.ts';
import { account, member, passkey, session, user } from '#lib/server/db/auth.schema.ts';
import * as t from '#lib/server/db/schema.ts';
import { bonusPrefix } from '#lib/server/lab.ts';

// Everything we hold about the signed-in user, as JSON (nFADP and GDPR access right).
// Secrets stay out: password hashes, OAuth and session tokens, passkey keys, 2FA secrets.
export const GET = async (ev) => {
	const id = requireUser(ev).id;
	const own = (table: PgTable & { userId: PgColumn }) =>
		db.select().from(table).where(eq(table.userId, id));
	const data = {
		exportedAt: new Date().toISOString(),
		profile: (
			await db
				.select({
					id: user.id,
					name: user.name,
					email: user.email,
					emailVerified: user.emailVerified,
					createdAt: user.createdAt,
					twoFactorEnabled: user.twoFactorEnabled,
					locale: user.locale
				})
				.from(user)
				.where(eq(user.id, id))
		)[0],
		signInMethods: await db
			.select({ provider: account.providerId, createdAt: account.createdAt })
			.from(account)
			.where(eq(account.userId, id)),
		sessions: await db
			.select({
				createdAt: session.createdAt,
				expiresAt: session.expiresAt,
				ipAddress: session.ipAddress,
				userAgent: session.userAgent
			})
			.from(session)
			.where(eq(session.userId, id)),
		passkeys: await db
			.select({ name: passkey.name, createdAt: passkey.createdAt })
			.from(passkey)
			.where(eq(passkey.userId, id)),
		organizations: await db
			.select({
				organizationId: member.organizationId,
				role: member.role,
				since: member.createdAt
			})
			.from(member)
			.where(eq(member.userId, id)),
		preferences: await own(t.userPref),
		progress: await own(t.exerciseProgress),
		checkRuns: await own(t.checkRun),
		xp: await own(t.xpEvent),
		badges: await own(t.badge),
		certificates: await own(t.certificate),
		workshops: await own(t.workshopMember),
		helpRequests: await own(t.helpRequest),
		subscriptions: await own(t.subscription),
		hourPacks: await own(t.labPack),
		// Who invited you stays out: that is the other account's data.
		invite: await db
			.select({
				code: t.referral.code,
				invited: sql<boolean>`${t.referral.referredBy} is not null`,
				createdAt: t.referral.createdAt
			})
			.from(t.referral)
			.where(eq(t.referral.userId, id)),
		// Hours support added, as 'lab_bonus:<user>:<month>' keys.
		labHours: await db
			.select({ key: t.setting.key, minutes: t.setting.value, at: t.setting.updatedAt })
			.from(t.setting)
			.where(sql`starts_with(${t.setting.key}, ${bonusPrefix(id)})`),
		environments: await own(t.environment),
		labAssignments: await own(t.vmAssignment),
		supportMessages: await own(t.supportMessage),
		events: await own(t.event)
	};
	return new Response(JSON.stringify(data, null, 2), {
		headers: {
			'content-type': 'application/json',
			'content-disposition': `attachment; filename="kubelab-data-${new Date().toISOString().slice(0, 10)}.json"`,
			'cache-control': 'no-store'
		}
	});
};
