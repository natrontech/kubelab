// Reads shared by the admin pages and the admin MCP (ADR 0022). Callers cap the page size.
import { asc, count, desc, eq, getTableColumns, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import {
	member,
	organization,
	supportMessage,
	supportReply,
	supportScreenshot,
	user,
	workshop
} from '#lib/server/db/schema.ts';
import { activeEnv, lastEnv, planFor, quota } from '#lib/server/lab.ts';
import type { Context as SupportContext } from '#lib/server/support.ts';
import { allCourses, courseById } from '#lib/server/catalog.ts';
import { contentRow, type ContentCounts } from '#lib/content-status.ts';

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const ms = (d: Date | null | undefined) => d?.getTime() ?? null;

// Last check run, lab request or own session: what "last active" means on the admin pages.
const lastActive = (id: ReturnType<typeof sql>) => sql<number | null>`(extract(epoch from greatest(
	(select max(c.created_at) from check_run c where c.user_id = ${id}),
	(select max(e.requested_at) from environment e where e.user_id = ${id}),
	(select max(s.updated_at) from session s where s.user_id = ${id} and s.impersonated_by is null)
)) * 1000)::float8`;

export async function userCounts() {
	const [counts] = await db.execute<{
		total: number;
		verified: number;
		admins: number;
		banned: number;
	}>(sql`select count(*)::int as total,
		count(*) filter (where email_verified)::int as verified,
		count(*) filter (where role = 'admin')::int as admins,
		count(*) filter (where banned)::int as banned
		from "user"`);
	return { ...counts };
}

/** Accounts whose email contains `q`, or whose ID is `q`. */
export async function searchUsers(q: string, limit: number, offset = 0) {
	const rows = await db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			role: user.role,
			banned: user.banned,
			verified: user.emailVerified,
			xp: sql<number>`(select coalesce(sum(x.amount), 0) from xp_event x where x.user_id = "user"."id")::int`,
			last: lastActive(sql`"user"."id"`)
		})
		.from(user)
		// A user ID from an event or a log finds its account too.
		.where(or(ilike(user.email, `%${likeEscape(q)}%`), eq(user.id, q)))
		.orderBy(asc(user.email), asc(user.id))
		.limit(limit + 1)
		.offset(offset);
	const shown = rows.slice(0, limit);
	// ponytail: one plan lookup per row; fine for 25 rows.
	const plans = await Promise.all(shown.map((r) => planFor(r.id)));
	return {
		users: shown.map((r, i) => ({ ...r, plan: plans[i].plan.name })),
		more: rows.length > limit
	};
}

export async function findUser(id: string) {
	if (!id || id.length > 100) return null;
	const [u] = await db.select().from(user).where(eq(user.id, id));
	return u ?? null;
}

/** One account, for support: plan, lab time, the running lab and its teams. */
export async function userDetail(u: typeof user.$inferSelect) {
	const [q, env, last, orgs, [seen]] = await Promise.all([
		quota(u.id),
		activeEnv(u.id),
		lastEnv(u.id),
		db
			.select({ id: organization.id, name: organization.name, role: member.role })
			.from(member)
			.innerJoin(organization, eq(organization.id, member.organizationId))
			.where(eq(member.userId, u.id))
			.orderBy(asc(organization.name)),
		db.execute<{ last: number | null }>(sql`select ${lastActive(sql`${u.id}`)} as last`)
	]);
	return {
		user: {
			id: u.id,
			name: u.name,
			email: u.email,
			role: u.role ?? 'user',
			banned: Boolean(u.banned),
			verified: u.emailVerified,
			createdAt: ms(u.createdAt)!,
			lastActive: seen?.last ?? null
		},
		plan: { name: q.plan.name, source: q.source, once: Boolean(q.plan.once) },
		lab: { used: q.used, total: q.total, bonus: q.bonus, packs: q.packs },
		env: env && {
			state: env.state,
			size: env.size,
			requestedAt: ms(env.requestedAt)!,
			onVM: Boolean(env.vmId)
		},
		// Same rule as FAILED_START: never ready, ended with an error, not a suspension.
		lastError:
			!env && last && !last.readyAt && last.error !== 'account suspended' ? last.error : null,
		orgs
	};
}

/** Mails admins sent this account from its page, newest first. The text is not kept. */
export async function sentMails(userId: string) {
	const rows = await db.execute<{ subject: string; at: number; by: string | null }>(sql`
		select e.props->>'subject' as subject, (extract(epoch from e.created_at) * 1000)::float8 as at,
			u.name as by
		from event e left join "user" u on u.id = e.user_id
		where e.name = 'admin_mail_user' and e.props->>'user' = ${userId}
		order by e.created_at desc limit 20`);
	return rows.map((r) => ({ ...r }));
}

/** Live first, then upcoming from the soonest, then ended from the latest. */
export async function workshopList(limit: number, offset = 0) {
	const rows = await db
		.select({
			id: workshop.id,
			title: workshop.title,
			code: workshop.code,
			courseId: workshop.courseId,
			seats: workshop.seats,
			startsAt: workshop.startsAt,
			endsAt: workshop.endsAt,
			endedAt: workshop.endedAt,
			joined: sql<number>`(select count(*) from workshop_member m where m.workshop_id = "workshop"."id" and m.role = 'learner')::int`,
			help: sql<number>`(select count(*) from help_request h where h.workshop_id = "workshop"."id" and h.status = 'open')::int`
		})
		.from(workshop)
		.orderBy(
			sql`case when ${workshop.endedAt} is not null or ${workshop.endsAt} <= now() then 2 when ${workshop.startsAt} <= now() then 0 else 1 end`,
			sql`case when ${workshop.endedAt} is null and ${workshop.startsAt} > now() then ${workshop.startsAt} end`,
			desc(workshop.startsAt),
			asc(workshop.id)
		)
		.limit(limit)
		.offset(offset);
	return rows.map((w) => ({
		...w,
		course: courseById(w.courseId)?.title ?? w.courseId,
		startsAt: w.startsAt.getTime(),
		endsAt: w.endsAt.getTime(),
		endedAt: w.endedAt?.getTime() ?? null
	}));
}

export const SUPPORT_STATUSES = ['new', 'answered', 'escalated', 'closed'];
/** Mail that still waits for us. The rest shows under All. */
const TODO = ['new', 'escalated'];

/** To do: what waits for us. All: the inbox. Spam: mail the webhook or an admin filed there. */
export type SupportView = 'todo' | 'all' | 'spam';

/** Support mail, open first: closed mail must not push an unanswered one off the page. */
export async function supportMessages(view: SupportView, limit: number, offset = 0) {
	const isSpam = eq(supportMessage.status, 'spam');
	const [messages, [{ todo, escalated, oldest, spam, total }]] = await Promise.all([
		db
			// verified: the account's address is confirmed. Before that, the account may not be
			// the address owner's (auth.ts claim()).
			.select({ ...getTableColumns(supportMessage), verified: user.emailVerified })
			.from(supportMessage)
			.leftJoin(user, eq(user.id, supportMessage.userId))
			.where(
				view === 'todo'
					? inArray(supportMessage.status, TODO)
					: view === 'spam'
						? isSpam
						: ne(supportMessage.status, 'spam')
			)
			// Escalated first, closed last. To do: oldest first, it waited longest. Else newest first.
			.orderBy(
				sql`${supportMessage.status} = 'escalated' desc`,
				sql`${supportMessage.status} = 'closed'`,
				view === 'todo' ? asc(supportMessage.createdAt) : desc(supportMessage.createdAt),
				asc(supportMessage.id)
			)
			.limit(limit + 1)
			.offset(offset),
		db
			.select({
				todo: sql<number>`(count(*) filter (where ${inArray(supportMessage.status, TODO)}))::int`,
				escalated: sql<number>`(count(*) filter (where ${supportMessage.status} = 'escalated'))::int`,
				/** When the oldest mail to do arrived, epoch ms. */
				oldest: sql<
					number | null
				>`(extract(epoch from min(${supportMessage.createdAt}) filter (where ${inArray(supportMessage.status, TODO)})) * 1000)::float8`,
				spam: sql<number>`(count(*) filter (where ${isSpam}))::int`,
				total: count()
			})
			.from(supportMessage)
	]);
	return {
		messages: messages.slice(0, limit).map((m) => ({ ...m, createdAt: m.createdAt.getTime() })),
		more: messages.length > limit,
		todo,
		escalated,
		oldest,
		spam,
		total: view === 'todo' ? todo : view === 'spam' ? spam : total - spam
	};
}

/** One support message with its thread, for /admin/support/[id] and the MCP's support_get. */
export async function supportThread(id: string) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
	const [m] = await db
		.select({
			...getTableColumns(supportMessage),
			verified: user.emailVerified,
			screenshot: sql<boolean>`${supportScreenshot.messageId} is not null`
		})
		.from(supportMessage)
		.leftJoin(user, eq(user.id, supportMessage.userId))
		.leftJoin(supportScreenshot, eq(supportScreenshot.messageId, supportMessage.id))
		.where(eq(supportMessage.id, id));
	if (!m) return null;
	const replies = await db
		.select({
			id: supportReply.id,
			staff: supportReply.staff,
			text: supportReply.text,
			createdAt: supportReply.createdAt,
			mailedAt: supportReply.mailedAt
		})
		.from(supportReply)
		.where(eq(supportReply.messageId, id))
		.orderBy(asc(supportReply.createdAt), asc(supportReply.id));
	return {
		...m,
		context: m.context as SupportContext | null,
		createdAt: m.createdAt.getTime(),
		seenAt: m.seenAt?.getTime() ?? null,
		replies: replies.map((r) => ({
			...r,
			createdAt: r.createdAt.getTime(),
			mailedAt: r.mailedAt?.getTime() ?? null
		}))
	};
}

/** The JPEG a learner attached in the Help panel, for /admin/support/[id]/screenshot. */
export async function supportScreenshotJpeg(id: string) {
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
	const [r] = await db
		.select({ jpeg: supportScreenshot.jpeg })
		.from(supportScreenshot)
		.where(eq(supportScreenshot.messageId, id));
	return r?.jpeg ?? null;
}

export const CONTENT_RANGES = { '30d': 30, '90d': 90, all: null } as const;
export type ContentRange = keyof typeof CONTENT_RANGES;

/**
 * Per exercise, from our own events: learners who started and finished it, and how many
 * check runs passed every check. Counts only, no learner data.
 */
export async function contentStats(range: ContentRange) {
	const days = CONTENT_RANGES[range];
	const since = days ? sql`and created_at > now() - make_interval(days => ${days})` : sql``;
	const rows = await db.execute<ContentCounts & { exercise: string }>(sql`
		select props->>'exercise' as exercise,
			count(distinct user_id) filter (where name = 'exercise_start')::int as started,
			count(distinct user_id) filter (where name = 'exercise_complete')::int as completed,
			count(*) filter (where name = 'check_run')::int as runs,
			count(*) filter (where name = 'check_run' and (props->>'total')::int > 0
				and (props->>'passed')::int = (props->>'total')::int)::int as passing
		from event
		where name in ('exercise_start', 'exercise_complete', 'check_run')
			and props->>'exercise' is not null ${since}
		group by 1`);
	const counts = new Map(rows.map((r) => [r.exercise, r]));
	const known = new Set<string>();
	const courses = allCourses().map((c) => ({
		id: c.id,
		title: c.title,
		exercises: c.exercises.map((e) => {
			known.add(e.id);
			return contentRow(e.id, e.title, counts.get(e.id));
		})
	}));
	const removed = rows
		.filter((r) => !known.has(r.exercise))
		.map((r) => contentRow(r.exercise, r.exercise, r));
	return { courses, removed, empty: rows.length === 0 };
}
