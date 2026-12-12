// The inbound webhook against Postgres (`make up`; CI starts one), with Resend's API stubbed.
// Everything runs on one connection, on which temporary tables hide support_message, user and
// what the admin checks read: the real tables stay untouched.
import { createHmac } from 'node:crypto';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const sql = postgres(process.env.DATABASE_URL ?? 'postgres://unset', {
	onnotice: () => {},
	max: 1
});
const up =
	!!process.env.DATABASE_URL &&
	(await sql`select 1`.then(
		() => true,
		() => false
	));
const KEY = 'test-secret-0123456789';
vi.doMock('$app/env/private', () => ({
	RESEND_WEBHOOK_SECRET: 'whsec_' + Buffer.from(KEY).toString('base64'),
	RESEND_API_KEY: 're_test',
	ORIGIN: 'http://localhost',
	SUPPORT_ADDRESS: 'support@kubelab.ch',
	LAB_GATEWAY_API: 'http://gateway.invalid',
	LAB_INTERNAL_TOKEN: 'test',
	LAB_MAX_VMS: 4
}));
vi.doMock('#lib/server/db/index.ts', () => ({ db: drizzle(sql), alone: vi.fn() }));
// account.ts only lends its retention query here: its neighbours stay out.
for (const m of ['auth', 'billing', 'email', 'events', 'errors', 'lab', 'mcp/oauth'])
	vi.doMock(`#lib/server/${m}.ts`, () => ({ ACTIVE: [], BillingError: Error }));
const { POST } = up ? await import('./+server.ts') : ({} as never);
const { attention } = up ? await import('#lib/server/attention.ts') : ({} as never);
const { oldSupportMessages } = up ? await import('#lib/server/account.ts') : ({} as never);

type Mail = { from: string; dmarc?: string; files?: string[]; subject?: string };
let n = 0;
/** Resend delivers one mail: the signed webhook, then the body from its API. Returns the row. */
async function receive({ from, dmarc = 'pass', files = [], subject = 'Hello' }: Mail) {
	const id = `mail-${++n}`;
	const attachments = files.map((content_disposition, i) => ({
		id: `a${i}`,
		filename: 'Rechnung.pdf',
		content_type: 'application/pdf',
		content_disposition
	}));
	vi.stubGlobal('fetch', async (url: string) => {
		if (!String(url).startsWith('https://api.resend.com/emails/receiving/'))
			throw new Error('no gateway in this test');
		return Response.json({
			subject,
			text: 'Im Anhang finden Sie Ihre Rechnung.',
			authentication: { spf: dmarc, dkim: dmarc, dmarc },
			attachments
		});
	});
	const body = JSON.stringify({
		type: 'email.received',
		data: { email_id: id, from, to: ['support@kubelab.ch'], subject, attachments }
	});
	const ts = Math.floor(Date.now() / 1000);
	const sig = createHmac('sha256', Buffer.from(KEY))
		.update(`${id}.${ts}.${body}`)
		.digest('base64');
	const res: Response = await POST({
		request: new Request('http://localhost/api/inbound', {
			method: 'POST',
			body,
			headers: { 'svix-id': id, 'svix-timestamp': String(ts), 'svix-signature': `v1,${sig}` }
		})
	} as never);
	expect(await res.json()).toEqual({ stored: true });
	const [row] =
		await sql`select id, status, user_id from support_message where resend_id = ${id}`;
	return row as { id: string; status: string; user_id: string | null };
}
/** What the admin sees without opening Support: the nav badge and the "Needs attention" row. */
const waiting = async () => {
	const a = await attention();
	return {
		badge: a.badges['/admin/support'].n,
		strip: a.issues.some((i) => i.title === 'Support is waiting')
	};
};

// Not in CI and no local database: nothing to run against.
describe.skipIf(!up && !process.env.CI)('inbound mail', () => {
	beforeAll(async () => {
		for (const t of ['support_message', 'user', 'environment', 'vm', 'pool_log', 'setting'])
			await sql`create temp table ${sql(t)} (like public.${sql(t)} including defaults)`;
		await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at)
			values ('u1', 'Ada', 'ada@example.test', true, now(), now()),
				('u2', 'Squat', 'squat@example.test', false, now(), now())`;
	});
	beforeEach(() => sql`truncate support_message`);
	afterAll(async () => {
		vi.unstubAllGlobals();
		await sql.end();
	});

	it('files the hotel invoice from a no-reply address under Spam: no badge, nothing waiting', async () => {
		const m = await receive({
			from: 'no-reply@shortlink.example',
			subject: 'Rechnung - Hotel',
			files: ['attachment']
		});
		expect(m.status).toBe('spam');
		await sql`update support_message set created_at = now() - interval '2 days'`;
		expect(await waiting()).toEqual({ badge: 0, strip: false });
	});

	it('puts mail from an account holder that passes DMARC in the inbox, attachment or not', async () => {
		const m = await receive({ from: 'ada@example.test', files: ['attachment'] });
		expect(m).toMatchObject({ status: 'new', user_id: 'u1' });
		expect((await waiting()).badge).toBe(1);
	});

	it('files a forged From under Spam and links it to no account', async () => {
		expect(await receive({ from: 'ada@example.test', dmarc: 'fail' })).toMatchObject({
			status: 'spam',
			user_id: null
		});
	});

	it('does not take an unconfirmed account for the sender', async () => {
		// Anyone can sign up with this address. Deleting that account must not take the mail.
		const m = await receive({
			from: 'squat@example.test',
			dmarc: 'gray',
			files: ['attachment']
		});
		expect(m).toMatchObject({ status: 'spam', user_id: null });
	});

	it('keeps a conversation in the inbox, and a file from a stranger nobody vouches for out', async () => {
		const pdf = { dmarc: 'gray', files: ['attachment'] };
		expect((await receive({ from: 'bob@example.test', ...pdf })).status).toBe('spam');
		// A PDF from an address that passes DMARC stays: a withdrawal can come this way.
		expect((await receive({ from: 'carol@example.test', files: ['attachment'] })).status).toBe(
			'new'
		);
		// A signature logo is no attachment, and a domain without DMARC is no forgery.
		expect(
			(await receive({ from: 'eve@example.test', dmarc: 'gray', files: ['inline'] })).status
		).toBe('new');
		expect((await receive({ from: 'eve@example.test', ...pdf })).status).toBe('new');
		// The conversation is no cover for a forged From.
		expect((await receive({ from: 'eve@example.test', dmarc: 'fail' })).status).toBe('spam');
	});

	it('lets later mail follow the admin: "Not spam" on one mail keeps the sender in the inbox', async () => {
		const pdf = { from: 'billing@example.test', dmarc: 'gray', files: ['attachment'] };
		const first = await receive(pdf);
		expect(first.status).toBe('spam');
		await sql`update support_message set status = 'new' where id = ${first.id}`;
		expect((await receive(pdf)).status).toBe('new');
	});

	it('stores a mail with NUL characters instead of failing every retry', async () => {
		expect((await receive({ from: 'da\0ve@example.test', subject: 'Hi\0 there' })).status).toBe(
			'new'
		);
		expect(await sql`select from_address, subject from support_message`).toEqual([
			{ from_address: 'dave@example.test', subject: 'Hi there' }
		]);
	});

	it("drops another product's mail without fetching or storing it", async () => {
		const fetched = vi.fn();
		vi.stubGlobal('fetch', fetched);
		const id = 'mail-briefr';
		const body = JSON.stringify({
			type: 'email.received',
			data: {
				email_id: id,
				from: 'jira@example.test',
				to: ['notices@briefr.example'],
				subject: 'SUP-1'
			}
		});
		const ts = Math.floor(Date.now() / 1000);
		const sig = createHmac('sha256', Buffer.from(KEY))
			.update(`${id}.${ts}.${body}`)
			.digest('base64');
		const res: Response = await POST({
			request: new Request('http://localhost/api/inbound', {
				method: 'POST',
				body,
				headers: {
					'svix-id': id,
					'svix-timestamp': String(ts),
					'svix-signature': `v1,${sig}`
				}
			})
		} as never);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ignored: true });
		expect(fetched).not.toHaveBeenCalled();
		expect(await sql`select 1 from support_message`).toHaveLength(0);
	});

	it('deletes spam after 30 days and other mail after 12 months', async () => {
		await sql`insert into support_message (from_address, subject, text, status, created_at) values
			('a@example.test', 'spam, 29 days', '', 'spam', now() - interval '29 days'),
			('a@example.test', 'spam, 31 days', '', 'spam', now() - interval '31 days'),
			('a@example.test', 'mail, 31 days', '', 'closed', now() - interval '31 days'),
			('a@example.test', 'mail, 366 days', '', 'new', now() - interval '366 days')`;
		await oldSupportMessages();
		expect(
			(await sql`select subject from support_message order by subject`).map((r) => r.subject)
		).toEqual(['mail, 31 days', 'spam, 29 days']);
	});
});
