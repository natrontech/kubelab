import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { captchaSolved, fromMail, MAILPIT, open } from './helpers.ts';

test('the request form loads its spam check on the first focus, not with the page', async ({
	page
}) => {
	const asked: string[] = [];
	page.on('request', (r) => r.url().includes('/api/altcha') && asked.push(r.url()));
	await open(page, '/workshops');
	await page.waitForLoadState('networkidle');
	const widget = page.locator('#request altcha-widget');
	await expect(widget).toHaveCount(0);
	expect(asked).toEqual([]);
	await page.getByLabel('Name').fill('E2E Trainer');
	await widget.waitFor({ timeout: 3000 }).catch(() => {});
	test.skip(!(await widget.count()), 'Runs with ALTCHA_HMAC_KEY set.');
	await captchaSolved(page);
	expect(asked).toHaveLength(1);
});

test('a workshop request lands in support and alerts only the admins', async ({ page }) => {
	const since = Date.now();
	const email = `team-${since}@example.test`;
	const company = `Acme ${since}`;
	await open(page, '/workshops');
	await page.getByLabel('Name').fill('E2E Trainer');
	await page.getByLabel('Work email').fill(email);
	await page.getByLabel('Company').fill(company);
	const form = page.locator('#request');
	await form.getByText('7 to 12 people').click();
	await form.getByText('One day', { exact: true }).click();
	await form.getByText('Remote', { exact: true }).click();
	await page.getByLabel('What should your team learn?').fill('<b>Helm</b> and RBAC');
	await captchaSolved(page);
	await page.getByRole('button', { name: 'Send request' }).click();
	await expect(page.getByText('We reply by email with dates and an offer.')).toBeFocused();

	const sql = postgres(process.env.DATABASE_URL!);
	const rows = await sql`SELECT id, from_address, text FROM support_message
		WHERE subject = ${`Workshop request: ${company}`}`;
	await sql`DELETE FROM support_message WHERE id = ${rows[0]?.id ?? null}`;
	await sql.end();
	expect(rows).toHaveLength(1);
	expect(rows[0].from_address).toBe(email);
	expect(rows[0].text).toContain('Team size: 7 to 12 people');
	expect(rows[0].text).toContain('<b>Helm</b> and RBAC');

	// The admins (ADMIN_EMAILS) get an alert with the fixed choices and none of the
	// requester's text.
	const alert = await fromMail('admin@example.test', /(waiting in \S+\/admin\/support)/, since);
	expect(alert).toMatch(/\/admin\/support$/);
	const inbox = await fetch(
		`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:"admin@example.test"')}`
	);
	const latest = (await inbox.json()).messages.find(
		(m: { Created: string }) => Date.parse(m.Created) >= since
	);
	expect(latest.Subject).toBe('Workshop request: One day, 7 to 12 people, Remote');
	expect(latest.Snippet).not.toContain(company);

	// The form cannot send mail to an address of the sender's choice.
	const mails = await fetch(
		`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`
	);
	expect((await mails.json()).messages_count).toBe(0);
});

test('a workshop request with an unknown option or a second address is refused', async ({
	page
}) => {
	await open(page, '/workshops');
	const ok = {
		name: 'X',
		email: 'x@example.test',
		size: '7 to 12 people',
		format: 'One day',
		place: 'Remote'
	};
	for (const bad of [
		{ size: '1000 people' },
		{ email: 'x <victim@example.test>' },
		{ email: 'x@y.test,root' }
	]) {
		const status = await page.evaluate(
			async (body) => {
				const f = new FormData();
				for (const [k, v] of Object.entries(body)) f.set(k, v);
				const r = await fetch('/workshops', {
					method: 'POST',
					body: f,
					headers: { 'x-sveltekit-action': 'true' }
				});
				return (await r.json()).status;
			},
			{ ...ok, ...bad }
		);
		expect(status, JSON.stringify(bad)).toBe(400);
	}
});

test('the formats show each day on a clock, one format at a time', async ({ page }) => {
	await open(page, '/workshops');
	const panel = page.locator('#format-panel');
	const block = (text: string) => panel.getByRole('listitem').filter({ hasText: text });
	// One day opens first: lunch at noon, and the day ends at 17:00.
	await expect(page.getByRole('tab', { name: 'One day' })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await expect(block('Lunch')).toContainText('12:00–13:00');
	await expect(block('Troubleshooting')).toContainText('15:00–17:00');
	// Arrow keys move between formats, as in every tab list.
	await page.getByRole('tab', { name: 'One day' }).press('ArrowRight');
	await expect(page.getByRole('tab', { name: 'Two days' })).toBeFocused();
	await expect(
		panel.getByRole('list', { name: 'Day 2' }).getByRole('listitem').first()
	).toHaveText(/RBAC & Security\s*09:00–11:00/);
	await page.getByRole('tab', { name: 'Half day' }).click();
	await expect(block('Services')).toContainText('12:00–13:00');
	await expect(panel).toContainText('Afternoon free');
});

test('the German calendar names the topics as its text does', async ({ page }) => {
	await open(page, '/de/workshops');
	await page.getByRole('tab', { name: 'Zwei Tage' }).click();
	const panel = page.locator('#format-panel');
	await expect(
		panel.getByRole('list', { name: 'Tag 1' }).getByRole('listitem').last()
	).toHaveText(/Fehlersuche\s*15:00–17:00/);
	const day2 = panel.getByRole('list', { name: 'Tag 2' }).getByRole('listitem');
	await expect(day2.first()).toHaveText(/RBAC & Sicherheit\s*09:00–11:00/);
	await expect(day2.last()).toHaveText(/Fehlersuche im Cluster\s*15:00–17:00/);
});

test('the request form and the questions next to it start their headings level', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/workshops');
	const top = async (name: string) =>
		(await page.getByRole('heading', { level: 2, name, exact: true }).boundingBox())!.y;
	expect(await top('Request a workshop')).toBe(await top('Questions'));
});
