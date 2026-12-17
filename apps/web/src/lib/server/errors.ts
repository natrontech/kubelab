// Unexpected server errors, grouped by kind for /admin/errors. The message is scrubbed
// before it is stored: errors quote input, and input can be an email, a token or a body.
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';

const QUOTED = /(["'`])(.*?)\1/g;
const IDENT = /^[\w.-]{1,40}$/;

/** The message without what could identify a person or a secret, at most 300 characters. */
export function scrub(message: string) {
	return (
		message
			.replace(/\?[^\s"'`<>]*/g, '?…') // query strings
			.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<email>')
			// Quoted identifiers ("vm", 'x') help; quoted input ("not json", 'a b') goes.
			.replace(QUOTED, (q, c: string, s: string) => (IDENT.test(s) ? q : `${c}…${c}`))
			.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<id>')
			.replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '<ip>')
			.replace(/\b([0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}\b/gi, '<ip>')
			.replace(/[A-Za-z0-9+/_=-]{24,}/g, '<token>')
			.replace(/\d{4,}/g, '<n>')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, 300) || '(no message)'
	);
}

/** An error's code (Postgres, Node) or its class name. */
export function kind(e: unknown) {
	if (!(e instanceof Error)) return typeof e;
	const code = (e as { code?: unknown }).code;
	return (typeof code === 'string' && /^[\w.-]{1,40}$/.test(code) ? code : e.name).slice(0, 40);
}

/**
 * The kind and message to store. Drizzle and fetch wrap the reason in `cause`: "Failed query:
 * select …" alone does not say why, so the cause's code and message lead.
 */
export function summary(e: unknown) {
	const cause = e instanceof Error && e.cause instanceof Error ? e.cause : null;
	// Drizzle appends the query parameters unquoted, where scrub cannot tell input apart.
	const text = (e instanceof Error ? e.message : String(e)).split('\nparams:')[0];
	return { name: kind(cause ?? e), message: scrub(cause ? `${cause.message} · ${text}` : text) };
}

/** Counts the error under its kind. Never throws: a failing record must not hide the error. */
export async function recordError(route: string | null, status: number, e: unknown) {
	const { name, message } = summary(e);
	try {
		await db.execute(sql`insert into server_error (route, status, name, message)
			values (${route ?? '(none)'}, ${status}, ${name}, ${message})
			on conflict (route, status, name, message) do update
			set count = server_error.count + 1, last_seen = now(), resolved_at = null`);
	} catch (err) {
		console.error('could not record the server error', err);
	}
}

export const oldServerErrors = () =>
	db.execute(sql`delete from server_error where last_seen < now() - interval '30 days'`);

type Group = {
	id: string;
	route: string;
	status: number;
	name: string;
	message: string;
	count: number;
	first: number;
	last: number;
	resolved: number | null;
};

const ms = (c: string) => sql.raw(`(extract(epoch from ${c}) * 1000)::float8`);

/** Newest first; open ones only unless `all`. Times in epoch milliseconds. */
export async function errorGroups(all: boolean) {
	const rows = await db.execute<Group>(sql`select id, route, status, name, message, count,
		${ms('first_seen')} as first, ${ms('last_seen')} as last, ${ms('resolved_at')} as resolved
		from server_error ${all ? sql`` : sql`where resolved_at is null`}
		order by last_seen desc limit 200`);
	return rows.map((r) => ({ ...r }));
}
