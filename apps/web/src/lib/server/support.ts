// In-app support: the Help panel (components/Support.svelte) files a message into the
// support queue (/admin/support), staff answer in the thread, and the learner reads it in
// the app, or by mail when they have not read it after a while (mailUnread).
import { error, json, type RequestEvent } from '@sveltejs/kit';
import { and, asc, count, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm';
import { ORIGIN } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { supportMessage, supportReply, supportScreenshot, user } from '#lib/server/db/schema.ts';
import { exerciseById, mayOpen } from '#lib/server/catalog.ts';
import { lastEnv, planFor } from '#lib/server/lab.ts';
import { layout, mailError, send } from '#lib/server/email.ts';
import { DAY, wait } from '#lib/server/limit.ts';
import { track } from '#lib/server/events.ts';
import { m } from '#lib/paraglide/messages.js';

export const KINDS = ['bug', 'question', 'idea', 'billing'] as const;
export type Kind = (typeof KINDS)[number];
const KIND_LABEL: Record<Kind, string> = {
	bug: 'Bug',
	question: 'Question',
	idea: 'Idea',
	billing: 'Billing'
};
export const MAX_TEXT = 4000;
export const MAX_SHOT = 1_000_000;
/** The panel redraws at most 1600 px: a bigger frame did not come from it. */
const MAX_SIDE = 4096;
/** Per account while kept (a year, account.ts): it bounds storage and the data export. */
const MAX_SHOTS = 20;
const HOUR = 3600_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A staff reply the learner has not opened in the app for this long goes out by mail. */
export const MAIL_AFTER = 10 * 60_000;

export class SupportError extends Error {
	constructor(
		message: string,
		readonly status = 400
	) {
		super(message);
	}
}

/** Signed in is enough: an unconfirmed address is a common reason to ask for help. */
export function learner(event: RequestEvent) {
	const u = event.locals.user;
	if (!u) error(401, 'Sign in first.');
	if (u.banned) error(403, 'This account is suspended.');
	return u;
}

/** A SupportError becomes its status and message, as JSON the panel shows. */
export async function answered<T>(fn: () => Promise<T>) {
	try {
		return json(await fn());
	} catch (e) {
		if (e instanceof SupportError) return json({ message: e.message }, { status: e.status });
		throw e;
	}
}

/** "Chrome 131 on macOS" from a user agent. Never the raw string: admins and the MCP read it. */
export function browser(ua: string) {
	const name =
		[
			['Edge', /Edg\/(\d+)/],
			['Firefox', /Firefox\/(\d+)/],
			['Chrome', /Chrome\/(\d+)/],
			['Safari', /Version\/(\d+)[.\d]* .*Safari/]
		].find(([, re]) => (re as RegExp).test(ua)) ?? null;
	const os = /iPhone|iPad/.test(ua)
		? 'iOS'
		: /Android/.test(ua)
			? 'Android'
			: /Mac OS X/.test(ua)
				? 'macOS'
				: /Windows/.test(ua)
					? 'Windows'
					: /Linux/.test(ua)
						? 'Linux'
						: null;
	if (!name || !os) return 'Unknown browser';
	return `${name[0]} ${(name[1] as RegExp).exec(ua)![1]} on ${os}`;
}

/** An app path the panel was opened on. Only the path: a query string can carry tokens. */
export const cleanPage = (p: unknown) =>
	typeof p === 'string' && /^\/[\w\-./~]{0,300}$/.test(p) ? p : '/app';

const cleanViewport = (v: unknown) =>
	typeof v === 'string' && /^\d{2,5}x\d{2,5}$/.test(v) ? v : null;

export type Context = {
	page: string;
	exercise?: { id: string; title: string };
	plan: string;
	lab: { state: string; size: string; since: string } | null;
	browser: string;
	viewport: string | null;
};

/**
 * What a message carries besides its text, built from our own rows and the request: never
 * terminal output, files, tokens or another learner's data. The panel shows it before sending.
 */
export async function context(
	userId: string,
	input: { page?: unknown; viewport?: unknown; ua: string }
): Promise<Context> {
	const page = cleanPage(input.page);
	const found = page.startsWith('/app/learn/') ? exerciseById(page.slice(11)) : undefined;
	// A private course's exercise title is not the learner's to attach unless they may open it.
	const [{ plan }, env, open] = await Promise.all([
		planFor(userId),
		lastEnv(userId),
		found ? mayOpen(userId, found.courseId) : false
	]);
	const ex = open ? found : undefined;
	return {
		page,
		...(ex ? { exercise: { id: ex.id, title: ex.title } } : {}),
		plan: plan.name,
		lab: env
			? { state: env.state, size: env.size, since: env.requestedAt.toISOString() }
			: null,
		browser: browser(input.ua),
		viewport: cleanViewport(input.viewport)
	};
}

function cleanText(t: unknown) {
	// Bidi controls can make a message read differently in the admin queue than it was sent.
	const s =
		typeof t === 'string'
			? t
					.replace(/\r\n/g, '\n')
					.replace(/[\u202A-\u202E\u2066-\u2069]/g, '')
					.trim()
			: '';
	if (!s) throw new SupportError('Write a message first.');
	if (s.length > MAX_TEXT) throw new SupportError(`Keep it under ${MAX_TEXT} characters.`);
	return s;
}

function limit(key: string, max: number, window: number) {
	const min = wait(key, max, window);
	if (min)
		throw new SupportError(
			`You sent several messages in a short time. Try again in ${min} ${min === 1 ? 'minute' : 'minutes'}.`,
			429
		);
}

/**
 * The optional screenshot: a JPEG the panel redrew, so anything else is refused, not
 * converted. The bytes are only ever served as image/jpeg, with nosniff, to admins and the sender.
 */
export async function screenshot(f: unknown) {
	if (f === undefined || f === null || f === '') return null;
	const bad = new SupportError('That screenshot could not be read. Remove it and add it again.');
	if (!(f instanceof File) || f.size < 4) throw bad;
	if (f.size > MAX_SHOT)
		throw new SupportError('The screenshot is too large. Try a smaller one.');
	const b = Buffer.from(await f.arrayBuffer());
	if (b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) throw bad;
	// A huge declared frame can stall the admin's browser when it decodes the image.
	const size = jpegSize(b);
	if (!size || !size.width || !size.height || size.width > MAX_SIDE || size.height > MAX_SIDE)
		throw bad;
	return b;
}

/** Width and height from a JPEG's frame header (SOFn), or null if the scan comes first. */
export function jpegSize(b: Buffer) {
	let i = 2;
	while (i + 9 < b.length && b[i] === 0xff) {
		const m = b[i + 1];
		if (m === 0xff) {
			i++; // fill byte
			continue;
		}
		if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
			return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
		// Only segments with a length may come before the frame: APPn, DHT, DAC, DQT, DRI, COM.
		// A marker without one (TEM, RSTn) makes a decoder read a frame this loop would skip.
		if (!(m >= 0xe0 && m <= 0xef) && ![0xc4, 0xcc, 0xdb, 0xdd, 0xfe].includes(m)) return null;
		i += 2 + b.readUInt16BE(i + 2);
	}
	return null;
}

/** A stored screenshot as a response: never sniffed, never run, never cached. */
export const jpegResponse = (jpeg: Buffer) =>
	new Response(new Uint8Array(jpeg), {
		headers: {
			'content-type': 'image/jpeg',
			'content-disposition': 'inline; filename="screenshot.jpg"',
			'cache-control': 'private, no-store',
			'content-security-policy': "default-src 'none'; sandbox",
			'x-content-type-options': 'nosniff'
		}
	});

/** The screenshot on one of the learner's own messages, or null. */
export async function ownScreenshot(userId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [r] = await db
		.select({ jpeg: supportScreenshot.jpeg })
		.from(supportScreenshot)
		.innerJoin(supportMessage, eq(supportMessage.id, supportScreenshot.messageId))
		.where(and(eq(supportScreenshot.messageId, id), eq(supportMessage.userId, userId)));
	return r?.jpeg ?? null;
}

type Author = { id: string; email: string; emailVerified: boolean };

/** Files a message from the Help panel into the support queue. */
export async function create(
	u: Author,
	input: {
		kind?: unknown;
		text?: unknown;
		page?: unknown;
		viewport?: unknown;
		screenshot?: unknown;
		ua: string;
	}
) {
	const kind = KINDS.find((k) => k === input.kind);
	if (!kind) throw new SupportError('Pick what it is about.');
	const text = cleanText(input.text);
	const jpeg = await screenshot(input.screenshot);
	if (jpeg) {
		// Text only until the address is confirmed: screenshots are what fills the disk.
		if (!u.emailVerified)
			throw new SupportError(
				'Confirm your address to add a screenshot. Send it without one.'
			);
		const [{ n }] = await db
			.select({ n: count() })
			.from(supportScreenshot)
			.innerJoin(supportMessage, eq(supportMessage.id, supportScreenshot.messageId))
			.where(eq(supportMessage.userId, u.id));
		if (n >= MAX_SHOTS)
			throw new SupportError(
				`We keep at most ${MAX_SHOTS} screenshots per account, and you reached that. Send it without one.`
			);
	}
	limit(`support:${u.id}`, 5, HOUR);
	limit(`support-day:${u.id}`, 20, DAY);
	const ctx = await context(u.id, input);
	const first = text.split('\n')[0];
	const row = await db.transaction(async (tx) => {
		const [row] = await tx
			.insert(supportMessage)
			.values({
				source: 'app',
				kind,
				context: ctx,
				userId: u.id,
				fromAddress: u.email,
				subject: `${KIND_LABEL[kind]}: ${first.length > 80 ? `${first.slice(0, 79)}…` : first}`,
				text,
				seenAt: new Date()
			})
			.returning({ id: supportMessage.id });
		if (jpeg) await tx.insert(supportScreenshot).values({ messageId: row.id, jpeg });
		return row;
	});
	await track('support_sent', u.id, { kind, screenshot: !!jpeg });
	return row.id;
}

/**
 * Staff replies the learner has not opened yet, per message. Plain names on purpose: in a
 * one-table select Drizzle drops the table from a column, and "id" would mean the reply's.
 */
const unreadSql = sql<number>`(select count(*) from support_reply r
	where r.message_id = support_message.id and r.staff
	and r.created_at > coalesce(support_message.seen_at, 'epoch'))::int`;

/** The learner's own in-app messages, newest first, for the panel's list. */
export async function threads(userId: string) {
	const rows = await db
		.select({
			id: supportMessage.id,
			kind: supportMessage.kind,
			text: supportMessage.text,
			status: supportMessage.status,
			createdAt: supportMessage.createdAt,
			unread: unreadSql,
			last: sql<Date>`coalesce((select max(r.created_at) from support_reply r
				where r.message_id = support_message.id), support_message.created_at)`.mapWith((v) => new Date(v))
		})
		.from(supportMessage)
		.where(and(eq(supportMessage.userId, userId), eq(supportMessage.source, 'app')))
		.orderBy(desc(supportMessage.createdAt))
		.limit(50);
	return rows
		.map((r) => ({
			id: r.id,
			kind: r.kind as Kind,
			excerpt: r.text.slice(0, 140),
			status: learnerStatus(r.status),
			unread: r.unread,
			last: r.last.getTime()
		}))
		.sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0) || b.last - a.last);
}

/** Escalated is ours: the learner sees it as open. */
const learnerStatus = (s: string) =>
	s === 'answered' ? 'answered' : s === 'closed' ? 'closed' : 'open';

/**
 * The dot on the Help button: threads with an unread staff reply. Waiting: threads that
 * wait for us, so the panel keeps asking for replies only while one can arrive.
 */
export async function badge(userId: string) {
	const [r] = await db
		.select({
			unread: sql<number>`(count(*) filter (where ${unreadSql} > 0))::int`,
			waiting: sql<number>`(count(*) filter (where ${supportMessage.status} in ('new', 'escalated')))::int`
		})
		.from(supportMessage)
		.where(and(eq(supportMessage.userId, userId), eq(supportMessage.source, 'app')));
	return { unread: r?.unread ?? 0, waiting: r?.waiting ?? 0 };
}

async function own(userId: string, id: string) {
	if (!UUID.test(id)) throw new SupportError('Not found.', 404);
	const [msg] = await db
		.select()
		.from(supportMessage)
		.where(
			and(
				eq(supportMessage.id, id),
				eq(supportMessage.userId, userId),
				eq(supportMessage.source, 'app')
			)
		);
	if (!msg) throw new SupportError('Not found.', 404);
	return msg;
}

/** One thread of the learner's. Opening it marks staff replies read, unless an admin impersonates. */
export async function thread(userId: string, id: string, markSeen = true) {
	const msg = await own(userId, id);
	const replies = await db
		.select({
			id: supportReply.id,
			staff: supportReply.staff,
			text: supportReply.text,
			createdAt: supportReply.createdAt
		})
		.from(supportReply)
		.where(eq(supportReply.messageId, id))
		.orderBy(asc(supportReply.createdAt), asc(supportReply.id));
	const [shot] = await db
		.select({ id: supportScreenshot.messageId })
		.from(supportScreenshot)
		.where(eq(supportScreenshot.messageId, id));
	if (markSeen)
		await db
			.update(supportMessage)
			.set({ seenAt: new Date() })
			.where(eq(supportMessage.id, id));
	return {
		id: msg.id,
		kind: msg.kind as Kind,
		status: learnerStatus(msg.status),
		text: msg.text,
		context: msg.context as Context | null,
		createdAt: msg.createdAt.getTime(),
		screenshot: !!shot,
		replies: replies.map((r) => ({ ...r, createdAt: r.createdAt.getTime() }))
	};
}

/** The learner answers in their thread: it goes back into the queue as new. */
export async function answer(userId: string, id: string, input: unknown) {
	const text = cleanText(input);
	// Counted before the lookup: guessing ids costs the same as answering.
	limit(`support-reply:${userId}`, 30, HOUR);
	limit(`support-reply-day:${userId}`, 100, DAY);
	await own(userId, id);
	await db.transaction(async (tx) => {
		await tx.insert(supportReply).values({ messageId: id, staff: false, userId, text });
		await tx
			.update(supportMessage)
			.set({ status: 'new', seenAt: new Date() })
			.where(eq(supportMessage.id, id));
	});
}

/**
 * Mails staff replies nobody opened in the app within MAIL_AFTER to the account's address.
 * Runs with the mail jobs. A reply older than a week is left alone.
 */
export async function mailUnread(now = new Date()) {
	const rows = await db
		.select({
			reply: supportReply.id,
			message: supportMessage.id,
			text: supportReply.text,
			email: user.email,
			locale: user.locale
		})
		.from(supportReply)
		.innerJoin(supportMessage, eq(supportMessage.id, supportReply.messageId))
		.innerJoin(user, eq(user.id, supportMessage.userId))
		.where(
			and(
				eq(supportReply.staff, true),
				isNull(supportReply.mailedAt),
				// An unconfirmed address may belong to someone else: the reply waits in the app.
				eq(user.emailVerified, true),
				lt(supportReply.createdAt, new Date(now.getTime() - MAIL_AFTER)),
				gt(supportReply.createdAt, new Date(now.getTime() - 7 * DAY)),
				sql`${supportReply.createdAt} > coalesce(${supportMessage.seenAt}, 'epoch')`
			)
		)
		.limit(100);
	let sent = 0;
	for (const r of rows) {
		// Claim it first: a second process or a crash after sending must not mail it twice.
		const [claimed] = await db
			.update(supportReply)
			.set({ mailedAt: now })
			.where(and(eq(supportReply.id, r.reply), isNull(supportReply.mailedAt)))
			.returning({ id: supportReply.id });
		if (!claimed) continue;
		const locale = r.locale === 'de' ? 'de' : 'en';
		const url = `${ORIGIN}/app?support=${r.message}`;
		const subject = m.mail_support_reply_subject({}, { locale });
		const body = m.mail_support_reply_text({ text: r.text }, { locale });
		try {
			await send({
				to: r.email,
				subject,
				text: `${body}\n\n${url}`,
				html: layout(
					subject,
					body,
					{ label: m.mail_support_reply_action({}, { locale }), url },
					{ locale }
				)
			});
			sent++;
		} catch (e) {
			console.error('support reply mail failed', mailError(e));
		}
	}
	return sent;
}
