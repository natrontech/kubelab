import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { loadContent } from '../src/lib/server/content.ts';
import { fromMail, login, open, PASSWORD, signUp } from './helpers.ts';

// scripts/seed.ts: Grace (learner@) is in the teacher's running workshop on Kubernetes basics.
const exercise = loadContent('../../content').find((c) => c.id === 'kubernetes-basics')!
	.exercises[0];

test('a participant asks the trainer a question, the trainer sees and resolves it', async ({
	browser
}) => {
	const question = `What does the kubelet do? ${Date.now()}`;
	const learner = await browser.newPage();
	await login(learner, 'learner@example.test');
	await open(learner, `/app/learn/${exercise.id}`);
	await learner.getByRole('button', { name: /Ask trainer|Trainer notified/ }).click();
	const dlg = learner.getByRole('dialog', { name: 'Ask your trainer' });
	await dlg.getByLabel('I have a question').check();
	await dlg.getByLabel('Message').fill(question);
	await dlg.getByRole('button', { name: 'Send' }).click();
	await expect(dlg).toBeHidden();
	await expect(learner.getByRole('button', { name: 'Trainer notified' })).toBeVisible();

	const teacher = await browser.newPage();
	await login(teacher, 'teacher@example.test');
	await open(teacher, '/app/teach');
	await teacher.getByRole('link', { name: /Kubernetes basics, half day/ }).click();
	const item = teacher.getByRole('listitem').filter({ hasText: question });
	await expect(item.getByText('Question', { exact: true })).toBeVisible();
	await item.getByRole('button', { name: 'Mark resolved' }).click();
	await expect(teacher.getByText(question)).toBeHidden();

	// Grace has finished exercises of the course, so the leaderboard ranks her.
	const board = teacher.getByRole('region', { name: 'Leaderboard' });
	await expect(board.getByText('Grace Hopper')).toBeVisible();
	await board.getByRole('button', { name: 'Show' }).click();
	const screen = teacher.getByRole('dialog', { name: /Leaderboard/ });
	await expect(screen.getByText('Grace H.').first()).toBeVisible();
	await expect(screen.getByText('Top score')).toBeVisible();
});

test.describe('in New York', () => {
	test.use({ timezoneId: 'America/New_York' });
	test('the workshop form names the time zone its times are in', async ({ page }) => {
		await login(page, 'teacher@example.test');
		await open(page, '/app/teach');
		await expect(page.locator('#ends-help')).toHaveText(
			'Up to 12 hours after the start. Times are in your time zone, America/New York.'
		);
	});
});

test('a workshop has at most as many seats as the team pays for', async ({ page }) => {
	// scripts/seed.ts: the teacher's team has 12 seats.
	await login(page, 'teacher@example.test');
	await open(page, '/app/teach');
	await expect(page.getByText('Up to 12, the seats of your team.')).toBeVisible();
	await page.getByLabel('Title').fill(`Too big ${Date.now()}`);
	await page.getByLabel('Seats').fill('13');
	await page.getByRole('button', { name: 'Create workshop' }).click();
	await expect(
		page.getByText('Your team has 12 seats, so a workshop has up to 12.')
	).toBeVisible();
	await expect(page).toHaveURL(/\/app\/teach$/);
});

test('the title example follows the course and the start day', async ({ page }) => {
	await login(page, 'teacher@example.test');
	await open(page, '/app/teach');
	const title = page.getByLabel('Title');
	await expect(title).toHaveAttribute('placeholder', /^Linux basics, \d{1,2} [A-Z][a-z]+$/);
	await page.getByRole('combobox', { name: 'Course' }).click();
	await page.getByRole('option', { name: 'Containers' }).click();
	await expect(title).toHaveAttribute('placeholder', /^Containers, \d{1,2} [A-Z][a-z]+$/);
});

test('workshops at the same time share the seats of the team', async ({ page }) => {
	const t = Date.now();
	const start = new Date(t + 3 * 86_400_000);
	start.setHours(9, 0, 0, 0);
	const at = (h: number) => new Date(start.getTime() + h * 3_600_000);
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		// Another trainer of the same team (the admin here) holds 8 of the 12 seats from 09:00 to 13:00.
		await sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
			SELECT organization_id, (SELECT id FROM "user" WHERE email = 'admin@example.test'),
				${`Seats ${t}`}, ${`E2E${t}`}, course_id, 8, ${at(0)}, ${at(4)}
			FROM workshop WHERE code = 'DEMO-2026'`;
		await login(page, 'teacher@example.test');
		await open(page, '/app/teach');
		await page.getByLabel('Title').fill(`Overlap ${t}`);
		await page.getByLabel('Seats').fill('5');
		// The date fields are a calendar widget: set the ISO values the form posts.
		for (const [name, d] of [
			['startsIso', at(2)],
			['endsIso', at(6)]
		] as const)
			await page
				.locator(`input[name=${name}]`)
				.evaluate((e, v) => ((e as HTMLInputElement).value = v), d.toISOString());
		await page.getByRole('button', { name: 'Create workshop' }).click();
		await expect(
			page.getByText(
				'Other workshops of your team use 8 of its 12 seats at that time. Seats count from 10 minutes before each start. This one can have up to 4.'
			)
		).toBeVisible();
		await expect(page).toHaveURL(/\/app\/teach$/);
	} finally {
		await sql`DELETE FROM workshop WHERE code = ${`E2E${t}`}`;
		await sql.end();
	}
});

test('a trainer frees a seat, and an owner who left the team loses the console', async ({
	browser
}) => {
	const page = await browser.newPage();
	const t = Date.now();
	const sql = postgres(process.env.DATABASE_URL!);
	const team = (owner: string, code: string) => sql`
		INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
		SELECT organization_id, (SELECT id FROM "user" WHERE email = ${owner}), ${`Next week ${t}`}, ${code},
			course_id, 4, now() + interval '7 days', now() + interval '7 days 4 hours'
		FROM workshop WHERE code = 'DEMO-2026' RETURNING id`;
	try {
		const [ws] = await team('teacher@example.test', `E2EA${t}`);
		await sql`INSERT INTO workshop_member (workshop_id, user_id, role)
			SELECT ${ws.id}, id, 'learner' FROM "user" WHERE email = 'new@example.test'`;
		await login(page, 'teacher@example.test');
		await open(page, `/app/teach/${ws.id}`);
		await expect(page.getByText('Upcoming', { exact: true })).toBeVisible();
		await page.getByRole('button', { name: 'Remove Alan Turing' }).click();
		await page
			.getByRole('dialog', { name: 'Remove Alan Turing?' })
			.getByRole('button', { name: 'Remove' })
			.click();
		await expect(page.getByText('Participant removed. Their seat is free.')).toBeVisible();
		await expect(page.getByRole('rowheader', { name: /Alan Turing/ })).toBeHidden();

		// A co-trainer removed from the team stops teaching its open workshops.
		const id = `e2e-trainer-${t}`;
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${id}, ${`Trainer ${t}`}, ${`${id}@example.test`}, true, now(), now())`;
		await sql`INSERT INTO member (id, organization_id, user_id, role, created_at)
			SELECT ${id}, organization_id, ${id}, 'member', now() FROM workshop WHERE id = ${ws.id}`;
		await sql`INSERT INTO workshop_member (workshop_id, user_id, role) VALUES (${ws.id}, ${id}, 'instructor')`;
		await open(page, '/app/settings/team');
		await page.getByRole('button', { name: `Remove Trainer ${t}` }).click();
		await page
			.getByRole('dialog', { name: `Remove Trainer ${t}?` })
			.getByRole('button', { name: 'Remove' })
			.click();
		await expect(page.getByText('Member removed. Their seat is free.')).toBeVisible();
		expect(await sql`SELECT 1 FROM workshop_member WHERE user_id = ${id}`).toHaveLength(0);

		// Learner Grace created this one for the team, but she does not administer it.
		const [gone] = await team('learner@example.test', `E2EB${t}`);
		const grace = await browser.newPage();
		await login(grace, 'learner@example.test');
		const r = await grace.goto(`/app/teach/${gone.id}`);
		expect(r?.status()).toBe(404);
	} finally {
		await sql`DELETE FROM workshop WHERE code IN (${`E2EA${t}`}, ${`E2EB${t}`})`;
		await sql`DELETE FROM "user" WHERE id = ${`e2e-trainer-${t}`}`;
		await sql.end();
	}
});

test('an admin who loses the role loses the workshops they created', async ({ page }) => {
	const t = Date.now();
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		// Only site admins create workshops without a team. Grace is a plain user now.
		const [ws] = await sql`
			INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
			SELECT null, (SELECT id FROM "user" WHERE email = 'learner@example.test'), ${`Former admin ${t}`},
				${`E2EC${t}`}, course_id, 4, now() + interval '7 days', now() + interval '7 days 4 hours'
			FROM workshop WHERE code = 'DEMO-2026' RETURNING id`;
		await login(page, 'learner@example.test');
		expect((await page.goto(`/app/teach/${ws.id}`))?.status()).toBe(404);
	} finally {
		await sql`DELETE FROM workshop WHERE code = ${`E2EC${t}`}`;
		await sql.end();
	}
});

test('ending a workshop before its start cancels it and frees its machines', async ({ page }) => {
	const t = Date.now();
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		const [w] =
			await sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
			SELECT organization_id, owner_id, ${`Later ${t}`}, ${`CAN${t}`}, course_id, 5,
				now() + interval '3 days', now() + interval '3 days 4 hours'
			FROM workshop WHERE code = 'DEMO-2026' RETURNING id, starts_at, ends_at`;
		await sql`INSERT INTO pool_reservation (workshop_id, size, count, starts_at, ends_at)
			VALUES (${w.id}, 'small', 5, ${w.starts_at}, ${w.ends_at})`;
		// A participant who joined early hears about it, not only on the day.
		const email = `e2e-canceled-${t}@example.test`;
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${`e2e-canceled-${t}`}, 'Early Bird', ${email}, true, now(), now())`;
		await sql`INSERT INTO workshop_member (workshop_id, user_id, role) VALUES (${w.id}, ${`e2e-canceled-${t}`}, 'learner')`;
		await login(page, 'teacher@example.test');
		await open(page, `/app/teach/${w.id}`);
		await page.getByRole('button', { name: 'Cancel workshop' }).click();
		const dlg = page.getByRole('dialog', { name: 'Cancel this workshop?' });
		await expect(dlg).toContainText('Participants who joined get an email.');
		await dlg.getByRole('button', { name: 'Cancel workshop' }).click();
		expect(
			await fromMail(email, /(The workshop planned for .+ does not take place\.)/, t)
		).toBeTruthy();
		await expect(page.locator('header').getByText('Canceled', { exact: true })).toBeVisible();
		const [r] =
			await sql`SELECT ends_at <= now() AS freed FROM pool_reservation WHERE workshop_id = ${w.id}`;
		expect(r.freed).toBe(true);
		await open(page, '/app/teach');
		await expect(
			page
				.getByRole('listitem')
				.filter({ hasText: `Later ${t}` })
				.getByText('Canceled')
		).toBeVisible();
	} finally {
		await sql`DELETE FROM workshop WHERE code = ${`CAN${t}`}`;
		await sql`DELETE FROM "user" WHERE id = ${`e2e-canceled-${t}`}`;
		await sql.end();
	}
});

test('an ended workshop no longer offers its join code', async ({ page }) => {
	const t = Date.now();
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		const [w] =
			await sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at, ended_at)
			SELECT organization_id, owner_id, ${`Ended ${t}`}, ${`END${t}`}, course_id, 5,
				now() - interval '3 hours', now() - interval '1 hour', now() - interval '1 hour'
			FROM workshop WHERE code = 'DEMO-2026' RETURNING id`;
		await login(page, 'teacher@example.test');
		await open(page, `/app/teach/${w.id}`);
		await expect(page.getByText('Nobody joined this workshop')).toBeVisible();
		await expect(page.getByText(`END${t}`).filter({ visible: true })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Show code' })).toHaveCount(0);
	} finally {
		await sql`DELETE FROM workshop WHERE code = ${`END${t}`}`;
		await sql.end();
	}
});

test('a trainer stops only the labs their workshop pays for', async ({ browser }) => {
	const t = Date.now();
	const email = `e2e-granted-${t}@example.test`;
	const own = `e2e-own-lab-${t}`;
	const sql = postgres(process.env.DATABASE_URL!);
	const lab = async (who: string) =>
		(
			await sql`SELECT e.state, e.workshop_id FROM environment e JOIN "user" u ON u.id = e.user_id
				WHERE u.id = ${who} OR u.email = ${who} ORDER BY e.requested_at DESC LIMIT 1`
		)[0];
	const member = (ws: string) => sql`INSERT INTO workshop_member (workshop_id, user_id, role)
		SELECT ${ws}, id, 'learner' FROM "user" WHERE email = ${email}`;
	try {
		// Starts in two hours: its plan already counts, as the running DEMO-2026 does.
		const [ws] = await sql`
			INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
			SELECT organization_id, owner_id, ${`Later today ${t}`}, ${`E2ED${t}`}, course_id, 4,
				now() + interval '2 hours', now() + interval '6 hours'
			FROM workshop WHERE code = 'DEMO-2026' RETURNING id`;
		const [demo] = await sql`SELECT id FROM workshop WHERE code = 'DEMO-2026'`;

		// A free learner starts a lab that the later workshop grants: the lab records it.
		const learner = await browser.newPage();
		await signUp(learner, email, `${PASSWORD}-${t}`);
		await member(ws.id);
		const start = await learner.request.post('/api/env', {
			data: { size: 'small' },
			headers: { origin: new URL(learner.url()).origin }
		});
		expect(start.ok(), await start.text()).toBe(true);
		expect((await lab(email)).workshop_id).toBe(ws.id);
		await sql`UPDATE environment SET state = 'ready' WHERE workshop_id = ${ws.id}`;

		// The running workshop grants the plan too: removing them from the later one leaves the lab.
		await member(demo.id);
		const page = await browser.newPage();
		await login(page, 'teacher@example.test');
		await open(page, `/app/teach/${ws.id}`);
		await page.getByRole('button', { name: 'Remove E2E Learner' }).click();
		await page
			.getByRole('dialog', { name: 'Remove E2E Learner?' })
			.getByRole('button', { name: 'Remove' })
			.click();
		await expect(page.getByText('Participant removed. Their seat is free.')).toBeVisible();
		expect((await lab(email)).state).toBe('ready');

		// Back in the later workshop only, next to a learner on their own free lab.
		await sql`DELETE FROM workshop_member WHERE workshop_id = ${demo.id}
			AND user_id = (SELECT id FROM "user" WHERE email = ${email})`;
		await member(ws.id);
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${own}, ${`Own Lab ${t}`}, ${`${own}@example.test`}, true, now(), now())`;
		await sql`INSERT INTO workshop_member (workshop_id, user_id, role) VALUES (${ws.id}, ${own}, 'learner')`;
		await sql`INSERT INTO environment (user_id, size, state, expires_at)
			VALUES (${own}, 'small', 'ready', now() + interval '1 hour')`;

		// Canceling the workshop before its start stops the lab it granted and leaves the learner's own.
		await open(page, `/app/teach/${ws.id}`);
		await page.getByRole('button', { name: 'Cancel workshop' }).click();
		await page
			.getByRole('dialog', { name: 'Cancel this workshop?' })
			.getByRole('button', { name: 'Cancel workshop' })
			.click();
		await expect(page.getByText('The workshop is canceled.')).toBeVisible();
		await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
		expect((await lab(email)).state).toBe('stopping');
		expect((await lab(own)).state).toBe('ready');
	} finally {
		await sql`DELETE FROM workshop WHERE code = ${`E2ED${t}`}`;
		await sql`DELETE FROM "user" WHERE id = ${own} OR email = ${email}`;
		await sql.end();
	}
});

test('a participant reaches no trainer endpoint, and asks only once per kind', async ({
	page,
	baseURL
}) => {
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		const [ws] = await sql`SELECT id FROM workshop WHERE code = 'DEMO-2026'`;
		await login(page, 'learner@example.test');
		expect((await page.request.get(`/app/teach/${ws.id}/live`)).status()).toBe(404);
		expect((await page.request.get(`/app/teach/${ws.id}/export`)).status()).toBe(404);
		const end = await page.request.post(`/app/teach/${ws.id}?/end`, {
			form: {},
			headers: { origin: baseURL! }
		});
		expect(end.status()).toBe(404);
		expect(
			(await sql`SELECT ended_at FROM workshop WHERE id = ${ws.id}`)[0].ended_at
		).toBeNull();

		// Three clicks at once leave one open request.
		const message = `Double click ${Date.now()}`;
		const asks = await Promise.all(
			[1, 2, 3].map(() =>
				page.request.post('/api/workshop/help', {
					data: { exerciseId: exercise.id, kind: 'problem', message },
					headers: { origin: baseURL! }
				})
			)
		);
		for (const r of asks) expect(r.ok(), `${r.status()} ${await r.text()}`).toBe(true);
		expect(
			await sql`SELECT 1 FROM help_request WHERE workshop_id = ${ws.id} AND kind = 'problem'
				AND status = 'open' AND message = ${message}`
		).toHaveLength(1);
	} finally {
		await sql`DELETE FROM help_request WHERE kind = 'problem' AND message LIKE 'Double click %'`;
		await sql.end();
	}
});

test('the CSV export opens in Excel with umlauts intact and no formulas', async ({ page }) => {
	const id = `e2e-csv-${Date.now()}`;
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		const [ws] = await sql`SELECT id FROM workshop WHERE code = 'DEMO-2026'`;
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${id}, '=Jürg Müller', ${`${id}@example.test`}, true, now(), now())`;
		await sql`INSERT INTO workshop_member (workshop_id, user_id) VALUES (${ws.id}, ${id})`;
		await login(page, 'teacher@example.test');
		const res = await page.request.get(`/app/teach/${ws.id}/export`);
		const body = await res.body();
		// Excel reads a CSV without a byte order mark as ANSI: "Müller" became "MÃ¼ller".
		expect([...body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
		const text = body.toString('utf8');
		expect(text).toContain("\n'=Jürg Müller,1,");
		expect(text).not.toMatch(/\n=/);
	} finally {
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});

test('the console lists live workshops first, then the next ones, then ended ones', async ({
	page
}) => {
	const t = Date.now();
	const sql = postgres(process.env.DATABASE_URL!);
	const add = (title: string, starts: string, ends: string) =>
		sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
			SELECT organization_id, owner_id, ${`${title} ${t}`}, ${`${title.toUpperCase()}${t}`}, course_id, 1,
				now() + ${starts}::interval, now() + ${ends}::interval
			FROM workshop WHERE code = 'DEMO-2026'`;
	try {
		await add('Later', '9 days', '9 days 4 hours');
		await add('Soon', '2 days', '2 days 4 hours');
		await add('Past', '-2 days', '-2 days 4 hours');
		await login(page, 'teacher@example.test');
		await open(page, '/app/teach');
		const titles = await page
			.getByRole('region', { name: 'Your workshops' })
			.getByRole('listitem')
			.locator('p.font-medium')
			.allTextContents();
		// The seeded DEMO-2026 runs now.
		const at = (title: string) => titles.indexOf(title);
		expect(at('Kubernetes basics, half day')).toBeGreaterThanOrEqual(0);
		expect(at(`Soon ${t}`)).toBeGreaterThan(at('Kubernetes basics, half day'));
		expect(at(`Later ${t}`)).toBeGreaterThan(at(`Soon ${t}`));
		expect(at(`Past ${t}`)).toBeGreaterThan(at(`Later ${t}`));
	} finally {
		await sql`DELETE FROM workshop WHERE title LIKE ${`% ${t}`}`;
		await sql.end();
	}
});

test('the trainer opening the join link gets the console, not a seat', async ({ page }) => {
	await login(page, 'teacher@example.test');
	await open(page, '/join/DEMO-2026');
	await expect(page.getByText('You run this workshop.')).toBeVisible();
	await expect(page.getByText('You are in.')).toHaveCount(0);
	await page.getByRole('link', { name: 'Open the console' }).click();
	await expect(page.getByRole('heading', { name: 'Kubernetes basics, half day' })).toBeVisible();
	await expect(page).toHaveURL(/\/app\/teach\/[0-9a-f-]{36}$/);
});

test('the console counts the exercises done in the workshop', async ({ page }) => {
	await login(page, 'teacher@example.test');
	await page.goto('/app/teach');
	await page.getByRole('link', { name: /DEMO-2026/ }).click();
	// Not "finished the last exercise": nobody gets through a 63-exercise course in a day.
	const total = page.locator('dt', { hasText: 'Exercises done' }).locator('+ dd');
	await expect(total).toBeVisible();
	const grace = await page
		.locator('li', { hasText: 'Grace Hopper' })
		.filter({ hasText: 'XP' })
		.first()
		.textContent();
	const hers = Number(grace!.match(/(\d+) done/)![1]);
	expect(hers).toBeGreaterThan(0);
	expect(Number(await total.textContent())).toBeGreaterThanOrEqual(hers);
});

test('on a phone, the trainer list keeps each workshop title readable', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await login(page, 'teacher@example.test');
	await open(page, '/app/teach');
	const title = page
		.getByRole('listitem')
		.filter({ hasText: 'DEMO-2026' })
		.getByText('Kubernetes basics, half day', { exact: true });
	// Before, code, seats and status kept the line and squeezed the title to about 60 px.
	expect((await title.boundingBox())!.width).toBeGreaterThan(150);
});

test('the console title keeps one line next to its actions', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await login(page, 'teacher@example.test');
	await page.goto('/app/teach');
	await page.getByRole('link', { name: /DEMO-2026/ }).click();
	const title = page.getByRole('heading', { level: 1 });
	await expect(title).toHaveText('Kubernetes basics, half day');
	const { height } = (await title.boundingBox())!;
	const line = await title.evaluate((h) => parseFloat(getComputedStyle(h).lineHeight));
	expect(height).toBeLessThan(line * 1.5);
});

test('a participant with progress continues from the join page where the course page does', async ({
	page
}) => {
	await login(page, 'learner@example.test');
	await open(page, '/app/courses/kubernetes-basics');
	const next = await page
		.getByRole('link', { name: 'Continue', exact: true })
		.getAttribute('href');
	await open(page, '/join/DEMO-2026');
	await expect(page.getByRole('link', { name: 'Continue', exact: true })).toHaveAttribute(
		'href',
		next!
	);
	// The agenda is the whole course: folded until asked for.
	const first = page.getByText('Check the kubectl version', { exact: true });
	await expect(first).toBeHidden();
	await page.locator('summary', { hasText: 'Agenda: 63 exercises' }).click();
	await expect(first).toBeVisible();
	// Joining a started workshop leads there too, not back to the first exercise.
	const res = await page.request.post('/join/DEMO-2026', {
		form: {},
		headers: { origin: new URL(page.url()).origin }
	});
	expect(await res.json()).toMatchObject({ type: 'redirect', location: next });
});

test('a long workshop title stays inside the page on a phone', async ({ page }) => {
	const t = Date.now();
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		await sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at, ended_at)
			SELECT organization_id, owner_id, ${`Kubernetes-Grundlagen für das Plattformteam ${t} `.padEnd(100, 'x')},
				${`LONG${t}`}, course_id, 5, now() - interval '3 hours', now() - interval '1 hour', now() - interval '1 hour'
			FROM workshop WHERE code = 'DEMO-2026'`;
		await page.setViewportSize({ width: 375, height: 800 });
		await login(page, 'teacher@example.test');
		await open(page, '/app/teach');
		await expect(page.getByText(`Plattformteam ${t}`)).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			375
		);
	} finally {
		await sql`DELETE FROM workshop WHERE code = ${`LONG${t}`}`;
		await sql.end();
	}
});

test('the join page says a workshop canceled before its start was canceled', async ({ page }) => {
	const raw = `X${String(Date.now()).slice(-7)}`;
	const code = `${raw.slice(0, 4)}-${raw.slice(4)}`;
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		await sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at, ended_at)
			SELECT organization_id, owner_id, 'Canceled one', ${code}, course_id, 5,
				now() + interval '3 days', now() + interval '3 days 4 hours', now()
			FROM workshop WHERE code = 'DEMO-2026'`;
		await open(page, `/join/${code}`);
		await expect(page.getByRole('status')).toHaveText(
			'Your trainer canceled this workshop. Log in to see your progress.'
		);
	} finally {
		await sql`DELETE FROM workshop WHERE code = ${code}`;
		await sql.end();
	}
});
