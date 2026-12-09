import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { axe, captchaSolved, fromMail, login, MAILPIT, open, signUp } from './helpers.ts';

// scripts/seed.ts. login() gives it a stand-in passkey; auth.e2e.ts adds a real one.
const ADMIN = 'admin@example.test';

test('an admin opens the new pages and helps a learner', async ({ page, browser }) => {
	await login(page, ADMIN, '/admin');

	await test.step('the charts cover the last 30 UTC days', async () => {
		const chart = page.getByRole('group', { name: /^Sign-ups\./ });
		await expect(chart.getByRole('img')).toHaveAccessibleName(/^Sign-ups per day, /);
		await page.getByRole('listitem').filter({ has: chart }).getByText('Show as table').click();
		await expect(
			page.getByRole('table', { name: 'Sign-ups per day' }).getByRole('rowheader')
		).toHaveCount(30);
		// The readout reads one day at a time: Home is the first day, End is today.
		const days = page.getByRole('table', { name: 'Sign-ups per day' }).getByRole('rowheader');
		const readout = page.getByRole('listitem').filter({ has: chart }).locator('[aria-live]');
		await chart.focus();
		await page.keyboard.press('Home');
		await expect(readout).toContainText(await days.first().innerText());
		await page.keyboard.press('End');
		await expect(readout).toContainText(`${await days.last().innerText()}, so far`);
	});

	await test.step('the overview fits a phone', async () => {
		// The fleet table once stretched the grid column to 447 px.
		const vp = page.viewportSize()!;
		await page.setViewportSize({ width: 390, height: 800 });
		await expect
			.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
			.toBe(390);
		await page.setViewportSize(vp);
	});

	await test.step('key numbers link to their pages', async () => {
		for (const [name, path] of [
			[/^Open support/, '/admin/support'],
			[/^Sign-ups today/, '/admin/users'],
			[/^Active learners, 7 days/, '/admin/insights'],
			[/^Paying customers/, '/admin/finance']
		] as const)
			await expect(page.getByRole('main').getByRole('link', { name })).toHaveAttribute(
				'href',
				path
			);
	});

	await test.step('on a phone the admin menu folds away and closes after a click', async () => {
		const vp = page.viewportSize()!;
		await page.setViewportSize({ width: 390, height: 800 });
		const nav = page.getByRole('navigation', { name: 'Admin' });
		await expect(nav).toBeHidden();
		const menu = page.getByRole('button', { name: 'Menu: Overview' });
		await menu.click();
		await expect(menu).toHaveAttribute('aria-expanded', 'true');
		await nav.getByRole('link', { name: 'Support' }).click();
		await expect(page).toHaveURL(/\/admin\/support$/);
		await expect(nav).toBeHidden();
		await expect(page.getByRole('button', { name: 'Menu: Support' })).toBeVisible();
		await page.setViewportSize(vp);
	});

	await test.step('workshops list live ones before upcoming ones', async () => {
		const sql = postgres(process.env.DATABASE_URL!);
		const t = Date.now();
		await sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
			SELECT organization_id, owner_id, t.title, t.code, course_id, 4, now() + t.starts, now() + t.starts + interval '4 hours'
			FROM workshop, (VALUES (${`E2E live ${t}`}, ${`E2EL${t}`}, interval '-1 hour'),
				(${`E2E next week ${t}`}, ${`E2EN${t}`}, interval '7 days')) AS t(title, code, starts)
			WHERE workshop.code = 'DEMO-2026'`;
		try {
			await open(page, '/admin/workshops');
			const titles = await page.getByRole('rowheader').allInnerTexts();
			const at = (s: string) => titles.findIndex((x) => x.startsWith(s));
			expect(at(`E2E live ${t}`)).toBeGreaterThanOrEqual(0);
			expect(at(`E2E live ${t}`)).toBeLessThan(at(`E2E next week ${t}`));
		} finally {
			await sql`DELETE FROM workshop WHERE code IN (${`E2EL${t}`}, ${`E2EN${t}`})`;
			await sql.end();
		}
	});

	await test.step('the kill switch pauses new labs, and focus follows', async () => {
		// A run that failed half-way may have left labs paused.
		const reset = postgres(process.env.DATABASE_URL!);
		await reset`DELETE FROM setting WHERE key = 'labs_paused'`;
		await reset.end();
		await open(page, '/admin');
		await page.getByRole('button', { name: 'Stop all new labs' }).click();
		const dlg = page.getByRole('dialog');
		await dlg.getByLabel('Confirmation').fill('stop labs');
		await dlg.getByRole('button', { name: 'Stop all new labs' }).click();
		await expect(page.getByRole('button', { name: 'Resume labs' })).toBeFocused();
		// "Needs attention" and the nav badge say so too.
		const paused = page.getByRole('link', { name: /^New labs are paused/ });
		await expect(paused).toHaveAttribute('href', '/admin#danger-title');
		await expect(paused).toContainText('Critical');
		await expect(
			page.getByRole('navigation', { name: 'Admin' }).getByRole('link', { name: /^Overview/ })
		).toHaveAccessibleName(/need attention, critical/);
		// A start is refused at once: it would only wait out the queue.
		const start = await page.request.post('/api/env', {
			headers: { origin: new URL(page.url()).origin },
			data: {}
		});
		expect(start.status()).toBe(409);
		expect((await start.json()).message).toBe('New labs are paused. Try again later.');
		await page.getByRole('button', { name: 'Resume labs' }).click();
		await expect(page.getByRole('button', { name: 'Stop all new labs' })).toBeFocused();
		await expect(paused).toHaveCount(0);
		const sql = postgres(process.env.DATABASE_URL!);
		const [k] = await sql`SELECT value FROM setting WHERE key = 'labs_paused'`;
		expect(k.value).toBe('false');
		await sql.end();
	});

	await test.step('suspend signs a learner out, unsuspend lets them back', async () => {
		const learner = `e2e-suspend-${Date.now()}@example.test`;
		const other = await browser.newPage();
		await signUp(other, learner);
		await open(page, `/admin/users?q=${encodeURIComponent(learner)}`);
		await page.getByRole('button', { name: `Actions for ${learner}` }).click();
		await page.getByRole('menuitem', { name: 'Suspend' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Suspend' }).click();
		await expect(page.getByText('Account suspended.')).toBeFocused();
		await other.goto('/app');
		await other.waitForURL('**/login**');
		await page.getByRole('button', { name: `Actions for ${learner}` }).click();
		await page.getByRole('menuitem', { name: 'Unsuspend' }).click();
		await expect(page.getByText('Account active again.')).toBeFocused();
		const sql = postgres(process.env.DATABASE_URL!);
		const rows = await sql`SELECT e.name FROM event e JOIN "user" u ON e.props->>'user' = u.id
			WHERE u.email = ${learner} AND e.name IN ('admin_ban', 'admin_unban') ORDER BY e.created_at`;
		expect(rows.map((r) => r.name)).toEqual(['admin_ban', 'admin_unban']);
		await sql.end();
		await other.close();
	});

	await test.step('the admin pages have no axe violations', async () => {
		for (const path of [
			'/admin',
			'/admin/users',
			'/admin/orgs',
			'/admin/content',
			'/admin/fleet',
			'/admin/support',
			'/admin/newsletter',
			'/admin/workshops',
			'/admin/workshops/new'
		])
			await axe(page, path);
		await open(page, '/admin/users?q=learner%40example.test');
		await page.getByRole('link', { name: 'Grace Hopper' }).click();
		await page.waitForURL(/\/admin\/users\/[^/?]+$/);
		await axe(page, new URL(page.url()).pathname);
		await open(page, '/admin/orgs');
		await page.getByRole('link', { name: 'Demo Corp' }).click();
		await page.waitForURL(/\/admin\/orgs\/[^/?]+$/);
		await axe(page, new URL(page.url()).pathname);
		await open(page, '/admin');
	});

	await test.step('support shows the mail to do, closed mail only under All', async () => {
		const t = Date.now();
		const sql = postgres(process.env.DATABASE_URL!);
		try {
			await sql`INSERT INTO support_message (from_address, subject, text, status) VALUES
				('a@example.test', ${`Open ${t}`}, 'help', 'new'),
				('b@example.test', ${`Done ${t}`}, 'thanks', 'closed')`;
			await sql`INSERT INTO support_message (from_address, subject, text, status, created_at)
				VALUES ('c@example.test', ${`Old ${t}`}, 'still waiting', 'new', now() - interval '3 days')`;
			await open(page, '/admin/support');
			const mail = page.getByRole('region', { name: 'Messages' });
			await expect(mail.getByText(`Open ${t}`, { exact: true })).toBeVisible();
			await expect(mail.getByText(`Done ${t}`, { exact: true })).toHaveCount(0);
			// To do lists the mail that waited longest first.
			const subjects = await mail.getByRole('listitem').allTextContents();
			const old = subjects.findIndex((s) => s.includes(`Old ${t}`));
			expect(old).toBeGreaterThan(-1);
			expect(old).toBeLessThan(subjects.findIndex((s) => s.includes(`Open ${t}`)));
			const row = mail.getByRole('listitem').filter({ hasText: `Open ${t}` });
			// The status saves once picked, and the confirmation offers Undo.
			const pick = async () => {
				await row.getByRole('combobox', { name: `Status of Open ${t}` }).click();
				await page.getByRole('option', { name: 'Closed' }).click();
				await expect(page.getByText(`Marked Closed: “Open ${t}”`)).toBeVisible();
				await expect(mail.getByText(`Open ${t}`, { exact: true })).toHaveCount(0);
				// Focus moves on to the next row, not back to the top of the page.
				await expect
					.poll(() => page.evaluate(() => document.activeElement?.tagName))
					.not.toBe('BODY');
			};
			await pick();
			await page.getByRole('button', { name: 'Undo' }).click();
			await expect(page.getByText(`Undone. “Open ${t}” is New again.`)).toBeVisible();
			await expect(mail.getByText(`Open ${t}`, { exact: true })).toBeVisible();
			await pick();
			await page.getByRole('link', { name: 'All' }).click();
			await expect(mail.getByText(`Open ${t}`, { exact: true })).toBeVisible();
			await expect(mail.getByText(`Done ${t}`, { exact: true })).toBeVisible();
		} finally {
			await sql`DELETE FROM support_message WHERE subject IN (${`Open ${t}`}, ${`Done ${t}`}, ${`Old ${t}`})`;
			await sql.end();
		}
	});

	await test.step('a fleet reservation names its workshop', async () => {
		const sql = postgres(process.env.DATABASE_URL!);
		try {
			const [w] = await sql`SELECT id, title, code FROM workshop WHERE code = 'DEMO-2026'`;
			const [r] =
				await sql`INSERT INTO pool_reservation (workshop_id, size, count, starts_at, ends_at)
				VALUES (${w.id}, 'small', 3, now() + interval '1 day', now() + interval '2 days') RETURNING id`;
			try {
				await open(page, '/admin/fleet');
				const list = page.getByRole('region', { name: 'Workshop reservations' });
				await expect(
					list.getByRole('listitem').filter({ hasText: '3 × small' })
				).toContainText(`${w.title} · ${w.code}`);
			} finally {
				await sql`DELETE FROM pool_reservation WHERE id = ${r.id}`;
			}
		} finally {
			await sql.end();
		}
	});

	await test.step('a long reserved workshop title fits a phone', async () => {
		const t = Date.now();
		const sql = postgres(process.env.DATABASE_URL!);
		const vp = page.viewportSize()!;
		try {
			const [w] =
				await sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
				SELECT organization_id, owner_id, ${`Kubernetes-Grundlagen für das Plattformteam ${t} `.padEnd(100, 'x')},
					${`FLT${t}`}, course_id, 3, now() + interval '5 days', now() + interval '5 days 4 hours'
				FROM workshop WHERE code = 'DEMO-2026' RETURNING id, starts_at, ends_at`;
			await sql`INSERT INTO pool_reservation (workshop_id, size, count, starts_at, ends_at)
				VALUES (${w.id}, 'small', 3, ${w.starts_at}, ${w.ends_at})`;
			await page.setViewportSize({ width: 375, height: 800 });
			await open(page, '/admin/fleet');
			await expect(page.getByText(`Plattformteam ${t}`)).toBeVisible();
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
		} finally {
			await page.setViewportSize(vp);
			await sql`DELETE FROM workshop WHERE code = ${`FLT${t}`}`;
			await sql.end();
		}
	});

	await test.step('the user table and a long name fit a phone', async () => {
		const t = Date.now();
		const id = `e2e-longname-${t}`;
		const sql = postgres(process.env.DATABASE_URL!);
		const vp = page.viewportSize()!;
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${id}, ${`Maximiliane-Alexandra-Wolfeschlegelsteinhausenberger-${t}`}, ${`e2e-longname-${t}@example.test`}, true, now(), now())`;
		await page.setViewportSize({ width: 390, height: 800 });
		try {
			// The buttons' hidden labels sat outside the card and widened the page to 1012 px.
			await open(page, '/admin/users?q=example.test');
			await expect(
				page.getByRole('button', { name: /^Actions for / }).first()
			).toBeAttached();
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
			await open(page, `/admin/users/${id}`);
			await expect(page.getByRole('heading', { level: 1 })).toContainText(String(t));
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
		} finally {
			await page.setViewportSize(vp);
			await sql`DELETE FROM "user" WHERE id = ${id}`;
			await sql.end();
		}
	});

	await test.step('organizations link to their members', async () => {
		await open(page, '/admin/orgs');
		await expect(page.getByRole('heading', { name: 'Organizations', level: 1 })).toBeVisible();
		await page.getByRole('link', { name: 'Demo Corp' }).click();
		await expect(page.getByRole('heading', { name: 'Demo Corp', level: 1 })).toBeVisible();
		// Numbers and words share one size, as on a user's page: "None" stood out in 30 px.
		const sizes = await page
			.locator('dt + dd')
			.evaluateAll((dds) => dds.map((d) => getComputedStyle(d).fontSize));
		expect(sizes).toHaveLength(4);
		expect(new Set(sizes).size).toBe(1);
		await page.getByRole('link', { name: 'Katherine Johnson' }).click();
		await expect(
			page.getByRole('heading', { name: 'Katherine Johnson', level: 1 })
		).toBeVisible();
	});

	await test.step('content status lists the courses', async () => {
		await open(page, '/admin/content?range=all');
		await expect(page.getByRole('heading', { name: 'Content', level: 1 })).toBeVisible();
		await expect(
			page
				.getByRole('heading', { name: 'Needs a look' })
				.or(page.getByText('No exercise activity in this range'))
		).toBeVisible();
	});

	await test.step('the seeded new learner is confirmed: nothing to resend', async () => {
		await open(page, '/admin/users?q=new@example.test');
		await page.getByRole('link', { name: 'Alan Turing' }).click();
		await expect(page.getByText('The email is confirmed. Nothing to send.')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Resend confirmation mail' })).toHaveCount(0);
	});

	// A learner who signed up and never clicked the link.
	const email = `e2e-unconfirmed-${Date.now()}@example.test`;
	const learner = await browser.newPage();
	await open(learner, '/signup');
	await learner.getByLabel('Name').fill('E2E Unconfirmed');
	await learner.getByLabel('Work or personal email').fill(email);
	await learner.getByRole('checkbox', { name: /I accept the terms/ }).check();
	await captchaSolved(learner);
	await learner.getByRole('button', { name: 'Create account', exact: true }).click();
	await learner.waitForURL(/\/check-email(\?|$)/);
	await learner.close();

	await test.step('resend the confirmation mail', async () => {
		await open(page, `/admin/users?q=${encodeURIComponent(email)}`);
		await page.getByRole('link', { name: 'E2E Unconfirmed' }).click();
		await page.waitForLoadState('networkidle');
		const since = Date.now() - 1_000;
		await page.getByRole('button', { name: 'Resend confirmation mail' }).click();
		await expect(
			page.getByText(`Confirmation mail requested for ${email}. At most 5 go out an hour.`)
		).toBeVisible();
		expect(await fromMail(email, /(https?:\/\/\S+confirm-email\S+)/, since)).toContain(
			'token='
		);
	});

	await test.step('add lab hours', async () => {
		await page.getByLabel('Hours to add').fill('2');
		await page.getByRole('button', { name: 'Add hours' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
		await expect(page.getByText('Added 2 h for this month.')).toBeVisible();
		await expect(page.getByText('Includes 2 h added by support')).toBeVisible();
	});

	await test.step('impersonate and stop', async () => {
		const back = page.url();
		await page.getByRole('button', { name: 'Impersonate' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
		await page.waitForURL('**/app');
		const banner = page.getByRole('complementary', { name: 'Impersonation' });
		await expect(banner).toContainText(email);
		// Looking only: no writes, no auth API besides the session.
		const origin = new URL(page.url()).origin;
		const post = (path: string) =>
			page.request.post(path, { headers: { origin }, data: {} }).then((r) => r.status());
		expect(await post('/api/auth/update-user')).toBe(403);
		expect(await post('/api/env')).toBe(403);
		expect((await page.request.get('/api/auth/list-sessions')).status()).toBe(403);
		expect((await page.request.get('/api/auth/get-session')).status()).toBe(200);
		const exp = await page.request.get('/app/settings/account/export');
		expect(exp.status()).toBe(403);
		expect(await exp.text()).toContain('Not while impersonating.');
		await banner.getByRole('button', { name: 'Stop impersonating' }).click();
		await page.waitForURL(back);
		await expect(
			page.getByRole('heading', { name: 'E2E Unconfirmed', level: 1 })
		).toBeVisible();
		await expect(page.getByRole('complementary', { name: 'Impersonation' })).toHaveCount(0);
	});

	await test.step('an admin cannot delete their own account', async () => {
		await open(page, '/app/settings/account');
		await page.getByLabel(/to confirm/).fill(ADMIN);
		await page.getByRole('button', { name: 'Delete my account' }).click();
		await expect(page.getByRole('alert')).toHaveText(
			'Admins cannot delete their account. Ask another admin to remove your admin role first.'
		);
	});

	await test.step('send a newsletter issue with an unsubscribe link', async () => {
		const to = `e2e-news-${Date.now()}@example.test`;
		const sql = postgres(process.env.DATABASE_URL!);
		await sql`INSERT INTO newsletter_subscriber (email, confirmed_at) VALUES (${to}, now())`;
		await open(page, '/admin/newsletter');
		const since = Date.now() - 1_000;
		await page.getByLabel('Subject').fill(`E2E issue ${since}`);
		await page.getByLabel('Text').fill('First paragraph.\n\nSecond paragraph.');
		await page.getByRole('button', { name: 'Send a test to me' }).click();
		await expect(page.getByText(`Sent a test to ${ADMIN}.`)).toBeVisible();
		await page.getByRole('button', { name: 'Send to all' }).click();
		await expect(page.getByText('Tick the box once the test looks right.')).toBeVisible();
		// A text changed after the test needs its own test.
		await page
			.getByLabel('Text')
			.fill('First paragraph.\n\nSecond paragraph, with a typo fixed.');
		await page.getByRole('checkbox', { name: /The test looks right/ }).check();
		await page.getByRole('button', { name: 'Send to all' }).click();
		await expect(
			page.getByText('The text changed since the last test. Send a test first.')
		).toBeVisible();
		await page.getByLabel('Text').fill('First paragraph.\n\nSecond paragraph.');
		await page.getByRole('checkbox', { name: /The test looks right/ }).check();
		await page.getByRole('button', { name: 'Send to all' }).click();
		await expect(page.getByText(/^Sent to \d+ subscribers?\.$/)).toBeVisible();
		await expect(
			page.getByRole('row', { name: new RegExp(`E2E issue ${since}`) })
		).toBeVisible();
		const delivered = () => sql`
			SELECT 1 FROM newsletter_delivery d JOIN newsletter_subscriber s ON s.id = d.subscriber_id
			WHERE s.email = ${to}`;
		expect(await delivered()).toHaveLength(1);
		// The same issue again resumes it: nobody gets it twice.
		await page.getByLabel('Subject').fill(`E2E issue ${since}`);
		await page.getByLabel('Text').fill('First paragraph.\n\nSecond paragraph.');
		await page.getByRole('button', { name: 'Send a test to me' }).click();
		await expect(page.getByText(`Sent a test to ${ADMIN}.`)).toBeVisible();
		// A send cleared the box: the next send needs it ticked again.
		const sure = page.getByRole('checkbox', { name: /The test looks right/ });
		await expect(sure).not.toBeChecked();
		await sure.check();
		await page.getByRole('button', { name: 'Send to all' }).click();
		await expect(page.getByText('Every subscriber has this issue already.')).toBeVisible();

		const unsubscribe = await fromMail(to, /Unsubscribe: (\S+)/, since);
		const { messages } = await (
			await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)
		).json();
		expect(messages).toHaveLength(1);
		const headers = await (
			await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}/headers`)
		).json();
		expect(headers['List-Unsubscribe']).toEqual([`<${unsubscribe}>`]);
		expect(headers['List-Unsubscribe-Post']).toEqual(['List-Unsubscribe=One-Click']);
		// RFC 8058: the mail provider POSTs to the same URL, without cookies or an Origin.
		const oneClick = await fetch(unsubscribe, {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: 'List-Unsubscribe=One-Click',
			redirect: 'manual'
		});
		expect(oneClick.status).toBe(200);
		expect(await sql`SELECT 1 FROM newsletter_subscriber WHERE email = ${to}`).toHaveLength(0);
		expect(await delivered()).toHaveLength(0);
		await sql.end();
	});

	await test.step('a new admin signs in again', async () => {
		// A session from before could rest on a social account alone (ADR 0011).
		const promoted = `e2e-promoted-${Date.now()}@example.test`;
		const other = await browser.newPage();
		await signUp(other, promoted);
		await open(page, `/admin/users?q=${encodeURIComponent(promoted)}`);
		await page.getByRole('button', { name: `Actions for ${promoted}` }).click();
		await page.getByRole('menuitem', { name: 'Make admin' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
		await expect(page.getByText('Now an admin.')).toBeVisible();
		await other.goto('/app');
		await other.waitForURL('**/login**');
		await other.close();

		// Removing the role ends the instructor row of a workshop they created without a team.
		const sql = postgres(process.env.DATABASE_URL!);
		const code = `E2ED${Date.now()}`;
		const [ws] = await sql`
			INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
			SELECT null, (SELECT id FROM "user" WHERE email = ${promoted}), 'Promoted', ${code},
				course_id, 4, now() + interval '7 days', now() + interval '7 days 4 hours'
			FROM workshop WHERE code = 'DEMO-2026' RETURNING id`;
		await sql`INSERT INTO workshop_member (workshop_id, user_id, role)
			SELECT ${ws.id}, id, 'instructor' FROM "user" WHERE email = ${promoted}`;
		// An impersonation they started ends with the role.
		const [learner] = await sql`SELECT id FROM "user" WHERE email = 'learner@example.test'`;
		const token = `e2e-imp-${Date.now()}`;
		await sql`INSERT INTO session (id, token, user_id, impersonated_by, expires_at, created_at, updated_at)
			SELECT ${token}, ${token}, ${learner.id}, id, now() + interval '1 hour', now(), now()
			FROM "user" WHERE email = ${promoted}`;
		await page.getByRole('button', { name: `Actions for ${promoted}` }).click();
		await page.getByRole('menuitem', { name: 'Remove admin' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Remove admin' }).click();
		await expect(page.getByText('Admin role removed.')).toBeVisible();
		await expect(page.getByText('Admin role removed.')).toBeFocused();
		expect(await sql`SELECT 1 FROM session WHERE token = ${token}`).toHaveLength(0);
		const [rec] = await sql`SELECT user_id FROM event WHERE name = 'admin_set_role'
			AND props->>'role' = 'user' ORDER BY created_at DESC LIMIT 1`;
		expect(rec.user_id).not.toBeNull();
		expect(await sql`SELECT 1 FROM workshop_member WHERE workshop_id = ${ws.id}`).toHaveLength(
			0
		);
		await sql`DELETE FROM workshop WHERE id = ${ws.id}`;
		await sql.end();
	});
	await test.step('a trainer runs only the workshop an admin assigned', async () => {
		const email = `e2e-trainer-${Date.now()}@example.test`;
		const trainer = await browser.newPage();
		await signUp(trainer, email);
		const sql = postgres(process.env.DATABASE_URL!);
		const [{ id }] = await sql`SELECT id FROM "user" WHERE email = ${email}`;

		await open(page, `/admin/users/${id}`);
		await page.getByRole('button', { name: 'Make trainer' }).click();
		await expect(page.getByText('This account is a trainer now.')).toBeVisible();

		const title = `Customer workshop ${Date.now()}`;
		await open(page, '/admin/workshops/new');
		await page.getByLabel('Title').fill(title);
		await page.getByRole('checkbox', { name: new RegExp(email) }).check();
		await page.getByRole('button', { name: 'Create workshop' }).click();
		await page.waitForURL(/\/app\/teach\/[0-9a-f-]{36}$/);
		const wid = page.url().split('/').at(-1)!;
		const [w] = await sql`SELECT organization_id, seats,
			(SELECT count(*)::int FROM pool_reservation WHERE workshop_id = ${wid}) AS pools,
			(SELECT role FROM workshop_member WHERE workshop_id = ${wid} AND user_id = ${id}) AS role
			FROM workshop WHERE id = ${wid}`;
		expect(w).toMatchObject({ organization_id: null, seats: 12, pools: 1, role: 'instructor' });

		await open(trainer, '/app/teach');
		await expect(trainer.getByRole('heading', { name: 'New workshop' })).toHaveCount(0);
		await trainer.getByRole('link', { name: title }).click();
		await expect(trainer.getByRole('heading', { name: title, level: 1 })).toBeVisible();
		await trainer.getByRole('button', { name: 'Broadcast' }).click();
		await trainer.getByLabel('Message').fill('Break until 10:30');
		await trainer.getByRole('button', { name: 'Send', exact: true }).click();
		await expect(trainer.getByText('Break until 10:30')).toBeVisible();

		// No admin pages, no creating, and nothing once the role is gone.
		await trainer.goto('/admin/workshops/new');
		await trainer.waitForURL('**/app');
		const create = await trainer.evaluate(async () => {
			const r = await fetch('/app/teach?/create', {
				method: 'POST',
				body: new FormData(),
				headers: { 'x-sveltekit-action': 'true' }
			});
			return r.status;
		});
		expect(create).toBe(403);
		await open(page, `/admin/users/${id}`);
		await page.getByRole('button', { name: 'Remove trainer' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Remove trainer role' }).click();
		await expect(page.getByText('This account is no longer a trainer.')).toBeVisible();
		const gone = await trainer.goto(`/app/teach/${wid}`);
		expect(gone?.status()).toBe(404);
		const rows =
			await sql`SELECT 1 FROM workshop_member WHERE workshop_id = ${wid} AND user_id = ${id}`;
		expect(rows).toHaveLength(0);

		await sql`DELETE FROM workshop WHERE id = ${wid}`;
		await sql.end();
		await trainer.close();
	});

	await test.step('on a phone, stats sit two a row and mail keeps its subject wide', async () => {
		await page.setViewportSize({ width: 375, height: 800 });
		await open(page, '/admin');
		const [a, b] = await page
			.locator('dl > div')
			.evaluateAll((cards) => cards.slice(0, 2).map((c) => c.getBoundingClientRect().top));
		expect(a).toBe(b);
		const t = Date.now();
		const sql = postgres(process.env.DATABASE_URL!);
		try {
			await sql`INSERT INTO support_message (from_address, subject, text, status)
				VALUES ('a@example.test', ${`Phone ${t}`}, 'help', 'new')`;
			await open(page, '/admin/support');
			// The subject is a link now: measure its line.
			const subject = page.locator('p', {
				has: page.getByRole('link', { name: `Phone ${t}`, exact: true })
			});
			// Before, the status form kept the line and left the subject about 150 px.
			expect((await subject.boundingBox())!.width).toBeGreaterThan(250);
		} finally {
			await sql`DELETE FROM support_message WHERE subject = ${`Phone ${t}`}`;
			await sql.end();
		}
	});
});
