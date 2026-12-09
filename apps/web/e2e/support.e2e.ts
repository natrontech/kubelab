import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { fromMail, login } from './helpers.ts';

// In-app support: a learner writes from the Help panel, an admin answers in /admin/support,
// the learner reads it in the panel, and an unread reply goes out by mail.
const sql = postgres(process.env.DATABASE_URL!, { max: 2, onnotice: () => {} });
test.afterAll(() => sql.end());

test('a learner asks in the app and reads the answer there', async ({ browser, request }) => {
	const t = Date.now();
	const id = `e2e-support-${t}`;
	const email = `${id}@example.test`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'E2E Support', ${email}, true, now(), now())`;
	const text = `The check says my pod is not running ${t}`;
	try {
		const learner = await (await browser.newContext()).newPage();
		await login(learner, email, '/app/exams');
		const help = learner.getByRole('button', { name: 'Help', exact: true });

		await test.step('send a bug with its context in one panel', async () => {
			await help.click();
			const sheet = learner.getByRole('dialog', { name: 'Support' });
			await expect(sheet).toBeVisible();
			await expect(sheet.getByText(`go to ${email} if you are away`)).toBeVisible();
			// The radios are visually hidden: people click their labels.
			await sheet.getByText('Bug', { exact: true }).click();
			await expect(sheet.getByRole('radio', { name: 'Bug' })).toBeChecked();
			await sheet.getByText('What we attach').click();
			await expect(sheet.getByText('/app/exams')).toBeVisible();
			await expect(sheet.getByText('Never attached: what is in your terminal')).toBeVisible();
			await learner.emulateMedia({ reducedMotion: 'reduce' });
			const { violations } = await new AxeBuilder({ page: learner })
				.include('dialog')
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
				.analyze();
			expect(violations.map((v) => v.id)).toEqual([]);
			await sheet.getByRole('button', { name: 'Send' }).click();
			await expect(sheet.getByRole('alert')).toHaveText('Write a few words first.');
			await sheet.getByLabel('Message', { exact: true }).fill(text);
			await sheet.getByLabel('Message', { exact: true }).press('ControlOrMeta+Enter');
			await expect(sheet.getByRole('heading', { name: 'Sent' })).toBeFocused();
			await learner.keyboard.press('Escape');
			await expect(sheet).toBeHidden();
			await expect(help).toBeFocused();
		});

		const [msg] = await sql<
			{
				id: string;
				kind: string;
				subject: string;
				context: { page: string; browser: string };
			}[]
		>`
			SELECT id, kind, subject, context FROM support_message WHERE user_id = ${id}`;
		expect(msg.kind).toBe('bug');
		expect(msg.subject).toBe(`Bug: ${text}`);
		expect(msg.context.page).toBe('/app/exams');
		expect(msg.context.browser).toMatch(/ on /);

		await test.step('an admin answers in the support queue', async () => {
			// Claude's draft goes into the box only on a click (ADR 0022).
			await sql`UPDATE support_message SET draft = 'Start the lab again, then run the check.'
				WHERE id = ${msg.id}`;
			const admin = await (await browser.newContext()).newPage();
			await login(admin, 'admin@example.test', '/admin/support');
			await admin.getByRole('link', { name: `Bug: ${text}` }).click();
			await expect(admin.getByText('/app/exams')).toBeVisible();
			const box = admin.getByLabel('Reply to the learner');
			await expect(box).toHaveValue('');
			await admin.getByRole('button', { name: "Use Claude's draft" }).click();
			await expect(box).toHaveValue('Start the lab again, then run the check.');
			await admin.getByRole('button', { name: 'Send reply' }).click();
			await expect(admin.getByText('Reply sent.')).toBeVisible();
			await expect(admin.getByText('not read yet')).toBeVisible();
			await admin.context().close();
		});

		await test.step('the learner sees the reply in the panel', async () => {
			await learner.reload();
			await expect(
				learner.getByRole('button', { name: 'Help, 1 unread reply' })
			).toBeVisible();
			await learner.getByRole('button', { name: 'Help, 1 unread reply' }).click();
			const sheet = learner.getByRole('dialog', { name: 'Support' });
			await sheet.getByRole('tab', { name: /Your messages/ }).click();
			await sheet.getByRole('button', { name: /New reply/ }).click();
			await expect(sheet.getByText('Start the lab again, then run the check.')).toBeVisible();
			await sheet.getByLabel('Write a reply').fill('That worked, thanks.');
			await sheet.getByRole('button', { name: 'Send reply' }).click();
			await expect(sheet.getByText('That worked, thanks.')).toBeVisible();
		});
		const [after] = await sql`SELECT status FROM support_message WHERE id = ${msg.id}`;
		expect(after.status).toBe('new');
		await learner.context().close();
	} finally {
		await sql`DELETE FROM support_message WHERE user_id = ${id}`;
		await sql`DELETE FROM "user" WHERE id = ${id}`;
	}
});

test('an unread reply goes out by mail once', async ({ request }) => {
	const t = Date.now();
	const id = `e2e-support-mail-${t}`;
	const email = `${id}@example.test`;
	// An unconfirmed address may be someone else's: its reply stays in the app.
	const unconfirmed = `e2e-support-unconfirmed-${t}`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'E2E Support Mail', ${email}, true, now(), now()),
			(${unconfirmed}, 'E2E Support Mail', ${`${unconfirmed}@example.test`}, false, now(), now())`;
	try {
		const [u] = await sql<{ id: string }[]>`INSERT INTO support_message
			(source, kind, user_id, from_address, subject, text, status, seen_at)
			VALUES ('app', 'question', ${unconfirmed}, ${`${unconfirmed}@example.test`}, 'Question: e2e', 'e2e', 'answered', now() - interval '1 hour')
			RETURNING id`;
		await sql`INSERT INTO support_reply (message_id, staff, text, created_at)
			VALUES (${u.id}, true, 'Not by mail', now() - interval '20 minutes')`;
		const [m] = await sql<{ id: string }[]>`INSERT INTO support_message
			(source, kind, user_id, from_address, subject, text, status, seen_at)
			VALUES ('app', 'question', ${id}, ${email}, 'Question: e2e', 'e2e', 'answered', now() - interval '1 hour')
			RETURNING id`;
		await sql`INSERT INTO support_reply (message_id, staff, text, created_at)
			VALUES (${m.id}, true, ${`Here is the answer ${t}`}, now() - interval '20 minutes')`;
		const run = async () => (await (await request.get('/api/dev/mail-jobs')).json()).support;
		expect(await run()).toBeGreaterThanOrEqual(1);
		expect(await fromMail(email, /(Here is the answer \d+)/)).toBe(`Here is the answer ${t}`);
		expect(await fromMail(email, /(https?:\/\/\S+\/app\?support=[0-9a-f-]+)/)).toContain(m.id);
		// Claimed: a second run sends nothing for it.
		const [r] = await sql`SELECT mailed_at FROM support_reply WHERE message_id = ${m.id}`;
		expect(r.mailed_at).not.toBeNull();
		const [n] = await sql`SELECT mailed_at FROM support_reply WHERE message_id = ${u.id}`;
		expect(n.mailed_at).toBeNull();
	} finally {
		await sql`DELETE FROM support_message WHERE user_id IN (${id}, ${unconfirmed})`;
		await sql`DELETE FROM "user" WHERE id IN (${id}, ${unconfirmed})`;
	}
});

test('the support API refuses strangers and other learners', async ({ page, request }) => {
	expect((await request.get('/api/support')).status()).toBe(401);
	// 401 from the API, or 403 from the cross-site check before it: never through.
	const post = await request.post('/api/support', { data: { kind: 'bug', text: 'x' } });
	expect([401, 403]).toContain(post.status());
	const t = Date.now();
	const [a, b] = [`e2e-support-a-${t}`, `e2e-support-b-${t}`];
	for (const id of [a, b])
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${id}, 'E2E Support', ${`${id}@example.test`}, true, now(), now())`;
	try {
		const [m] = await sql<{ id: string }[]>`INSERT INTO support_message
			(source, kind, user_id, from_address, subject, text)
			VALUES ('app', 'bug', ${b}, ${`${b}@example.test`}, 'Bug: private', 'private') RETURNING id`;
		await login(page, `${a}@example.test`, '/app/exams');
		expect((await page.request.get(`/api/support/${m.id}`)).status()).toBe(404);
		const post = await page.request.post(`/api/support/${m.id}`, {
			data: { text: 'hi' },
			headers: { origin: new URL(page.url()).origin }
		});
		expect(post.status()).toBe(404);
		const list = await (await page.request.get('/api/support?page=/app')).json();
		expect(list.threads).toEqual([]);
		expect(list.context.page).toBe('/app');
		// Only the path: a query string or a foreign URL never becomes the page.
		const odd = await (await page.request.get('/api/support?page=https://evil.test/x')).json();
		expect(odd.context.page).toBe('/app');
	} finally {
		await sql`DELETE FROM support_message WHERE user_id IN (${a}, ${b})`;
		await sql`DELETE FROM "user" WHERE id IN (${a}, ${b})`;
	}
});

test('an admin signed in as the learner reads without a trace and cannot write', async ({
	page
}) => {
	const t = Date.now();
	const id = `e2e-support-imp-${t}`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'E2E Support', ${`${id}@example.test`}, true, now(), now())`;
	try {
		const [m] = await sql<{ id: string }[]>`INSERT INTO support_message
			(source, kind, user_id, from_address, subject, text, seen_at)
			VALUES ('app', 'bug', ${id}, ${`${id}@example.test`}, 'Bug: e2e', 'e2e', now() - interval '1 hour')
			RETURNING id`;
		await sql`INSERT INTO support_reply (message_id, staff, text) VALUES (${m.id}, true, 'Unread')`;
		const [admin] = await sql`SELECT id FROM "user" WHERE email = 'admin@example.test'`;
		await login(page, `${id}@example.test`, '/app/exams', admin.id);
		expect((await page.request.get(`/api/support/${m.id}`)).ok()).toBe(true);
		const [after] = await sql`SELECT seen_at < now() - interval '30 minutes' AS old
			FROM support_message WHERE id = ${m.id}`;
		expect(after.old).toBe(true);
		const post = await page.request.post(`/api/support/${m.id}`, {
			data: { text: 'hi' },
			headers: { origin: new URL(page.url()).origin }
		});
		expect(post.status()).toBe(403);
	} finally {
		await sql`DELETE FROM support_message WHERE user_id = ${id}`;
		await sql`DELETE FROM "user" WHERE id = ${id}`;
	}
});

// A 1×1 PNG: the panel redraws it as a JPEG before it leaves the browser.
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
	'base64'
);

test('a screenshot is opt-in, shown before sending and only its sender and admins see it', async ({
	browser
}) => {
	const t = Date.now();
	const id = `e2e-support-shot-${t}`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'E2E Support', ${`${id}@example.test`}, true, now(), now())`;
	try {
		const learner = await (await browser.newContext()).newPage();
		await login(learner, `${id}@example.test`, '/app/exams');
		await learner.getByRole('button', { name: 'Help', exact: true }).click();
		const sheet = learner.getByRole('dialog', { name: 'Support' });
		await sheet.getByLabel('Message', { exact: true }).fill(`See the screenshot ${t}`);
		await sheet.locator('input[type=file]').setInputFiles({
			name: 'shot.png',
			mimeType: 'image/png',
			buffer: PNG
		});
		await expect(
			sheet.getByRole('img', { name: 'The screenshot you are sending' })
		).toBeVisible();
		await expect(sheet.getByRole('button', { name: 'Remove screenshot' })).toBeFocused();
		await sheet.getByRole('button', { name: 'Remove screenshot' }).click();
		await expect(sheet.getByRole('button', { name: 'Add a screenshot' })).toBeFocused();

		// Pasted into the message: the caret stays there. Dropped on the sheet: attached, and
		// the browser does not open the file.
		const message = sheet.getByLabel('Message', { exact: true });
		await message.focus();
		const give = (type: 'paste' | 'drop') =>
			learner.evaluate(
				([type, b64]) => {
					const dt = new DataTransfer();
					const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
					dt.items.add(new File([bytes], 'shot.png', { type: 'image/png' }));
					const target = document.querySelector(
						type === 'paste'
							? '#support-text'
							: 'dialog[aria-labelledby="support-title"]'
					)!;
					const e =
						type === 'paste'
							? new ClipboardEvent('paste', {
									clipboardData: dt,
									bubbles: true,
									cancelable: true
								})
							: new DragEvent('drop', {
									dataTransfer: dt,
									bubbles: true,
									cancelable: true
								});
					target.dispatchEvent(e);
					return e.defaultPrevented;
				},
				[type, PNG.toString('base64')] as const
			);
		expect(await give('paste')).toBe(true);
		await expect(
			sheet.getByRole('img', { name: /The screenshot you are sending/ })
		).toBeVisible();
		await expect(message).toBeFocused();
		await sheet.getByRole('button', { name: 'Remove screenshot' }).click();
		expect(await give('drop')).toBe(true);
		await expect(
			sheet.getByRole('img', { name: /The screenshot you are sending/ })
		).toBeVisible();
		await sheet.getByRole('button', { name: 'Send', exact: true }).click();
		await expect(sheet.getByRole('heading', { name: 'Sent' })).toBeVisible();

		const [msg] = await sql`SELECT m.id, s.jpeg FROM support_message m
			JOIN support_screenshot s ON s.message_id = m.id WHERE m.user_id = ${id}`;
		expect([...msg.jpeg.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);

		// The admin route stays the admin's, also for the learner's own screenshot.
		const own = await learner.request.get(`/admin/support/${msg.id}/screenshot`, {
			maxRedirects: 0
		});
		expect(own.headers()['content-type']).not.toBe('image/jpeg');

		// Only a JPEG gets in: the panel always sends one.
		const fake = await learner.request.post('/api/support', {
			multipart: {
				kind: 'bug',
				text: 'x',
				screenshot: { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<svg/>') }
			},
			headers: { origin: new URL(learner.url()).origin }
		});
		expect(fake.status()).toBe(400);
		// The learner's own copy: the data export links it, and only the owner opens it.
		const exported = await (await learner.request.get('/app/settings/account/export')).json();
		const [copy] = exported.supportScreenshots;
		expect(copy.url).toMatch(new RegExp(`/api/support/${msg.id}/screenshot$`));
		const mine = await learner.request.get(`/api/support/${msg.id}/screenshot`);
		expect(mine.headers()['content-type']).toBe('image/jpeg');
		expect((await mine.body()).equals(msg.jpeg)).toBe(true);

		// An unconfirmed address sends text only: screenshots are what fill the disk.
		await sql`UPDATE "user" SET email_verified = false WHERE id = ${id}`;
		const unconfirmed = await learner.request.post('/api/support', {
			multipart: {
				kind: 'bug',
				text: 'x',
				screenshot: { name: 'x.jpg', mimeType: 'image/jpeg', buffer: msg.jpeg }
			},
			headers: { origin: new URL(learner.url()).origin }
		});
		expect(unconfirmed.status()).toBe(400);
		expect((await unconfirmed.json()).message).toMatch(/Confirm your address/);
		await learner.context().close();

		const admin = await (await browser.newContext()).newPage();
		await login(admin, 'admin@example.test', `/admin/support/${msg.id}`);
		await expect(
			admin.getByRole('img', { name: /Screenshot the learner attached/ })
		).toBeVisible();
		const img = await admin.request.get(`/admin/support/${msg.id}/screenshot`);
		expect(img.headers()['content-type']).toBe('image/jpeg');
		expect(img.headers()['x-content-type-options']).toBe('nosniff');
		// The learner route serves only the sender, admins included.
		expect((await admin.request.get(`/api/support/${msg.id}/screenshot`)).status()).toBe(404);
		await admin.context().close();
	} finally {
		await sql`DELETE FROM support_message WHERE user_id = ${id}`;
		await sql`DELETE FROM "user" WHERE id = ${id}`;
	}
});
