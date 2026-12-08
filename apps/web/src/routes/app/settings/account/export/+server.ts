import { error } from '@sveltejs/kit';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { requireUser } from '#lib/server/api.ts';
import { db } from '#lib/server/db/index.ts';
import {
	account,
	invitation,
	member,
	organization,
	passkey,
	session,
	user
} from '#lib/server/db/auth.schema.ts';
import * as t from '#lib/server/db/schema.ts';
import { bonusPrefix } from '#lib/server/lab.ts';
import { wait } from '#lib/server/limit.ts';

// ponytail: one export at a time per process (one web replica). The screenshots make an export
// up to some 30 MB in memory; stream the JSON if exports get larger or the app scales out.
let exporting = false;

// Everything we hold about the signed-in user, as JSON (nFADP and GDPR access right).
// Secrets stay out: OAuth and session tokens, passkey keys.
export const GET = async (ev) => {
	// Support sees the app as the learner does, not a bulk copy of their data.
	if (ev.locals.session?.impersonatedBy) error(403, 'Not while impersonating.');
	const { id, email } = requireUser(ev);
	// Screenshots make an export up to some 15 MB: a few an hour is plenty.
	if (exporting) error(503, 'Another export is running. Try again in a minute.');
	if (wait(`export:${id}`, 3))
		error(429, 'You downloaded your data several times. Try again in an hour.');
	exporting = true;
	try {
		const own = (table: PgTable & { userId: PgColumn }) =>
			db.select().from(table).where(eq(table.userId, id));
		const attempts = await db.select().from(t.examAttempt).where(eq(t.examAttempt.userId, id));
		const ended = attempts.filter((a) => a.state !== 'active');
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
				// Support's impersonation sessions are support's record, not the learner's.
				.where(and(eq(session.userId, id), isNull(session.impersonatedBy))),
			passkeys: await db
				.select({ name: passkey.name, createdAt: passkey.createdAt })
				.from(passkey)
				.where(eq(passkey.userId, id)),
			organizations: await db
				.select({
					organizationId: member.organizationId,
					name: organization.name,
					role: member.role,
					since: member.createdAt
				})
				.from(member)
				.innerJoin(organization, eq(organization.id, member.organizationId))
				.where(eq(member.userId, id)),
			// Invites to your address, and the ones you sent (the address you typed).
			teamInvites: await db
				.select({
					team: organization.name,
					email: invitation.email,
					status: invitation.status,
					sentByYou: sql<boolean>`${invitation.inviterId} = ${id}`,
					createdAt: invitation.createdAt,
					expiresAt: invitation.expiresAt
				})
				.from(invitation)
				.innerJoin(organization, eq(organization.id, invitation.organizationId))
				.where(
					or(
						eq(invitation.inviterId, id),
						sql`lower(${invitation.email}) = lower(${email})`
					)
				),
			preferences: await own(t.userPref),
			progress: await own(t.exerciseProgress),
			checkRuns: await own(t.checkRun),
			xp: await own(t.xpEvent),
			badges: await own(t.badge),
			certificates: await own(t.certificate),
			workshops: await own(t.workshopMember),
			workshopsYouRan: await db.select().from(t.workshop).where(eq(t.workshop.ownerId, id)),
			// Which trainer answered stays out: that is the other account's data.
			helpRequests: await db
				.select({
					id: t.helpRequest.id,
					workshopId: t.helpRequest.workshopId,
					exerciseId: t.helpRequest.exerciseId,
					kind: t.helpRequest.kind,
					message: t.helpRequest.message,
					status: t.helpRequest.status,
					createdAt: t.helpRequest.createdAt,
					resolvedAt: t.helpRequest.resolvedAt
				})
				.from(t.helpRequest)
				.where(eq(t.helpRequest.userId, id)),
			exams: attempts,
			// Check results stay on the server until the exam ends: none from a running attempt.
			examTasks: ended.length
				? await db
						.select()
						.from(t.examTask)
						.where(
							inArray(
								t.examTask.attemptId,
								ended.map((a) => a.id)
							)
						)
				: [],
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
			// Claude's unsent draft and Resend's mail id are support's working notes, not yours.
			supportMessages: await db
				.select({
					id: t.supportMessage.id,
					source: t.supportMessage.source,
					kind: t.supportMessage.kind,
					from: t.supportMessage.fromAddress,
					subject: t.supportMessage.subject,
					text: t.supportMessage.text,
					context: t.supportMessage.context,
					status: t.supportMessage.status,
					createdAt: t.supportMessage.createdAt
				})
				.from(t.supportMessage)
				.where(eq(t.supportMessage.userId, id)),
			// The threads under them, without the ids of the admins who answered.
			supportReplies: await db
				.select({
					messageId: t.supportReply.messageId,
					fromSupport: t.supportReply.staff,
					text: t.supportReply.text,
					createdAt: t.supportReply.createdAt
				})
				.from(t.supportReply)
				.innerJoin(t.supportMessage, eq(t.supportMessage.id, t.supportReply.messageId))
				.where(eq(t.supportMessage.userId, id)),
			// The screenshots you added, as base64 JPEG.
			supportScreenshots: await db
				.select({
					messageId: t.supportScreenshot.messageId,
					// Base64 from Postgres: no hex text and Buffer copy of every image in memory.
					jpeg: sql<string>`translate(encode(${t.supportScreenshot.jpeg}, 'base64'), E'\n', '')`,
					createdAt: t.supportScreenshot.createdAt
				})
				.from(t.supportScreenshot)
				.innerJoin(t.supportMessage, eq(t.supportMessage.id, t.supportScreenshot.messageId))
				.where(eq(t.supportMessage.userId, id)),
			// Keyed by address: the newsletter needs no account.
			newsletter: await db
				.select({
					email: t.subscriber.email,
					confirmedAt: t.subscriber.confirmedAt,
					createdAt: t.subscriber.createdAt
				})
				.from(t.subscriber)
				.where(sql`lower(${t.subscriber.email}) = lower(${email})`),
			events: await own(t.event)
		};
		return new Response(JSON.stringify(data, null, 2), {
			headers: {
				'content-type': 'application/json',
				'content-disposition': `attachment; filename="kubelab-data-${new Date().toISOString().slice(0, 10)}.json"`,
				'cache-control': 'no-store'
			}
		});
	} finally {
		exporting = false;
	}
};
