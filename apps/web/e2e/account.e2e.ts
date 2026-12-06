import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { PASSWORD, emailCode, fromMail, login, open, signUp } from './helpers.ts';

test('a learner deletes their account in Settings', async ({ page }) => {
	const email = `e2e-delete-${Date.now()}@example.test`;
	const password = `${PASSWORD}-${Date.now()}`;
	await signUp(page, email, password);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	// The sign-in after verification counts as activity for the retention job.
	const [{ n }] =
		await sql`SELECT count(*)::int AS n FROM event WHERE user_id = ${u.id} AND name = 'sign_in'`;
	expect(n).toBeGreaterThanOrEqual(1);
	// A team only they own goes with them; nobody could manage or pay for it after.
	const org = crypto.randomUUID();
	await sql`INSERT INTO organization (id, name, slug, created_at) VALUES (${org}, 'Gone Corp', ${org}, now())`;
	await sql`INSERT INTO member (id, organization_id, user_id, role, created_at)
		VALUES (${crypto.randomUUID()}, ${org}, ${u.id}, 'owner', now())`;
	// An invite to their address from a team that stays goes too.
	const [demo] = await sql`SELECT m.organization_id AS id, m.user_id FROM member m
		JOIN organization o ON o.id = m.organization_id
		WHERE o.slug = 'demo-corp' AND m.role = 'owner' LIMIT 1`;
	const inv = crypto.randomUUID();
	await sql`INSERT INTO invitation (id, organization_id, email, role, status, expires_at, created_at, inviter_id)
		VALUES (${inv}, ${demo.id}, ${email.toUpperCase()}, 'member', 'accepted', now(), now(), ${demo.user_id})`;

	await open(page, '/app/settings/account');
	await page.getByLabel(/to confirm/).fill(email);
	// A session alone is not enough: a wrong password stops it.
	await page.getByLabel('Your password').fill('not-the-password');
	await page.getByRole('button', { name: 'Delete my account' }).click();
	await expect(page.getByRole('alert')).toHaveText('Your password is not correct.');
	await page.getByLabel('Your password').fill(password);
	await page.getByRole('button', { name: 'Delete my account' }).click();
	await page.waitForURL((url) => url.pathname === '/');
	expect(await sql`SELECT 1 FROM "user" WHERE id = ${u.id}`).toHaveLength(0);
	expect(await sql`SELECT 1 FROM event WHERE user_id = ${u.id}`).toHaveLength(0);
	expect(await sql`SELECT 1 FROM organization WHERE id = ${org}`).toHaveLength(0);
	expect(await sql`SELECT 1 FROM invitation WHERE id = ${inv}`).toHaveLength(0);
	await sql.end();
});

test('a team member sees their team in Settings and leaves it', async ({ page }) => {
	const email = `e2e-leave-${Date.now()}@example.test`;
	await signUp(page, email, `${PASSWORD}-${Date.now()}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const [org] = await sql`SELECT id FROM organization WHERE slug = 'demo-corp'`;
	const [owner] =
		await sql`SELECT user_id FROM member WHERE organization_id = ${org.id} AND role = 'owner'`;
	await sql`INSERT INTO member (id, organization_id, user_id, role, created_at)
		VALUES (${crypto.randomUUID()}, ${org.id}, ${u.id}, 'member', now())`;
	// Leaving runs no Better Auth hook: the team's open workshops lose them as a trainer too.
	const code = `LEAVE-${Date.now()}`;
	const [ws] =
		await sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
		VALUES (${org.id}, ${owner.user_id}, 'Leave test', ${code}, 'kubernetes-basics', 5, now(), now() + interval '2 hours')
		RETURNING id`;
	await sql`INSERT INTO workshop_member (workshop_id, user_id, role) VALUES (${ws.id}, ${u.id}, 'instructor')`;
	try {
		await open(page, '/app/settings/team');
		await expect(page.getByRole('heading', { name: 'Demo Corp' })).toBeVisible();
		await expect(page.getByText('The team plan gives you everything in Pro.')).toBeVisible();
		await page.getByRole('button', { name: 'Leave team' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Leave team' }).click();
		await expect(page.getByText('You left the team.')).toBeVisible();
		expect(await sql`SELECT 1 FROM member WHERE user_id = ${u.id}`).toHaveLength(0);
		expect(await sql`SELECT 1 FROM workshop_member WHERE user_id = ${u.id}`).toHaveLength(0);
	} finally {
		await sql`DELETE FROM workshop WHERE id = ${ws.id}`;
		await sql.end();
	}
});

test('an account without a password is deleted only right after a sign-in', async ({ page }) => {
	const id = `e2e-nopw-${Date.now()}`;
	const email = `${id}@example.test`;
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'No password', ${email}, true, now(), now())`;
	try {
		await emailCode(page, email);
		await page.waitForURL(/\/app/);
		await sql`UPDATE session SET created_at = now() - interval '11 minutes' WHERE user_id = ${id}`;
		await open(page, '/app/settings/account');
		await page.getByLabel(/to confirm/).fill(email);
		await page.getByRole('button', { name: 'Delete my account' }).click();
		await expect(page.getByRole('alert')).toHaveText(
			'Sign out and sign in again, then delete within 10 minutes.'
		);
		await sql`UPDATE session SET created_at = now() WHERE user_id = ${id}`;
		await page.getByRole('button', { name: 'Delete my account' }).click();
		await page.waitForURL((url) => url.pathname === '/');
		expect(await sql`SELECT 1 FROM "user" WHERE id = ${id}`).toHaveLength(0);
	} finally {
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});

test('inactive accounts get a warning, then are deleted after 30 days; unconfirmed ones after 7', async ({
	request
}) => {
	const t = Date.now();
	const id = (k: string) => `e2e-ret-${k}-${t}`;
	const sql = postgres(process.env.DATABASE_URL!);
	const old = new Date(t - 800 * 86400_000);
	for (const k of ['idle', 'idle-de', 'warned', 'active', 'paid', 'admin', 'banned'])
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at, role, banned, locale)
			VALUES (${id(k)}, 'E2E', ${id(k) + '@example.test'}, true, ${old}, ${old},
				${k === 'admin' ? 'admin' : 'user'}, ${k === 'banned'}, ${k === 'idle-de' ? 'de' : null})`;
	const ago = (days: number) => new Date(t - days * 86400_000);
	await sql`INSERT INTO event (user_id, name, props, created_at) VALUES
		(${id('active')}, 'sign_in', '{}', ${ago(10)}),
		(${id('idle')}, 'mail_streak', '{}', ${ago(5)}),
		(${id('warned')}, 'mail_inactive', '{}', ${ago(31)})`;
	// An admin action names the account: the record stays, without the link to them.
	await sql`INSERT INTO event (user_id, name, props)
		VALUES (${id('admin')}, 'admin_ban', ${sql.json({ user: id('warned') })})`;
	await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
		VALUES (${'sub_' + id('paid')}, ${id('paid')}, 'cus_e2e', 'pro', 'canceled', 1, ${ago(-20)})`;
	// Unconfirmed email sign-ups go after 7 days, unless they were ever used.
	for (const [k, days] of [
		['unconfirmed', 8],
		['unconfirmed-new', 2],
		['unconfirmed-gh', 8],
		['unconfirmed-used', 8]
	] as const)
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${id(k)}, 'E2E', ${id(k) + '@example.test'}, false, ${ago(days)}, ${ago(days)})`;
	await sql`INSERT INTO account (id, account_id, provider_id, user_id, updated_at)
		VALUES (${id('gh')}, ${id('gh')}, 'github', ${id('unconfirmed-gh')}, now())`;
	// Signed in once (a reset link, then GitHub unlinked): a real account, kept.
	await sql`INSERT INTO event (user_id, name, props) VALUES (${id('unconfirmed-used')}, 'sign_in', '{}')`;

	const res = await (await request.get('/api/dev/retention')).json();
	expect(res.error).toBeUndefined();
	expect(res.unconfirmed).toBeGreaterThanOrEqual(1);
	const left = (await sql`SELECT id FROM "user" WHERE id LIKE ${`e2e-ret-%-${t}`}`).map(
		(r) => r.id
	);
	expect(left.sort()).toEqual(
		[
			id('active'),
			id('admin'),
			id('banned'),
			id('idle'),
			id('idle-de'),
			id('paid'),
			id('unconfirmed-new'),
			id('unconfirmed-gh'),
			id('unconfirmed-used')
		].sort()
	);
	expect(
		await sql`SELECT user_id, props FROM event WHERE name = 'admin_ban' AND user_id = ${id('admin')}`
	).toEqual([{ user_id: id('admin'), props: {} }]);
	expect(
		await fromMail(id('idle') + '@example.test', /(Sign in before .+ to keep your account)/)
	).toBeTruthy();
	// In the language the learner signed up in.
	expect(
		await fromMail(id('idle-de') + '@example.test', /(Melde dich vor dem .+ an, dann bleiben)/)
	).toBeTruthy();

	// A second run sends nothing more and deletes nothing more.
	await request.get('/api/dev/retention');
	const [{ n }] =
		await sql`SELECT count(*)::int AS n FROM event WHERE user_id = ${id('idle')} AND name = 'mail_inactive'`;
	expect(n).toBe(1);
	await sql`DELETE FROM "user" WHERE id LIKE ${`e2e-ret-%-${t}`}`;
	await sql.end();
});

test('a team plan covers as many members as it has seats, earliest first', async ({ page }) => {
	const t = Date.now();
	const email = `e2e-seat-${t}@example.test`;
	await signUp(page, email, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [me] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const org = `e2e-seat-${t}`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${org}, 'E2E owner', ${org + '-owner@example.test'}, true, now(), now())`;
	await sql`INSERT INTO organization (id, name, slug, created_at) VALUES (${org}, 'E2E seats', ${org}, now())`;
	await sql`INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES
		(${org + '-a'}, ${org}, ${org}, 'owner', now() - interval '1 day'),
		(${org + '-b'}, ${org}, ${me.id}, 'member', now())`;
	await sql`INSERT INTO subscription (id, organization_id, stripe_customer_id, plan, status, seats, current_period_end)
		VALUES (${'sub_' + org}, ${org}, 'cus_e2e', 'team', 'active', 1, now() + interval '30 days')`;
	const plan = async () => {
		await open(page, '/app');
		await page.getByRole('button', { name: 'Account menu' }).click();
		return page
			.locator('#account-menu')
			.getByText(/ plan$/)
			.textContent();
	};

	// One seat: the owner joined first and has it.
	expect(await plan()).toBe('Free plan');
	await sql`UPDATE subscription SET seats = 2 WHERE id = ${'sub_' + org}`;
	expect(await plan()).toBe('Team plan');

	await sql`DELETE FROM organization WHERE id = ${org}`;
	await sql`DELETE FROM "user" WHERE id = ${org}`;
	await sql.end();
});

test('hour packs count after the plan, expire after a year and show what is left', async ({
	page
}) => {
	const t = Date.now();
	const email = `e2e-pack-${t}@example.test`;
	await signUp(page, email, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [me] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const day = 86400_000;
	await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
		VALUES (${'sub_' + t}, ${me.id}, 'cus_e2e', 'pro', 'active', 1, now() + interval '30 days')`;
	const bought = new Date(t - 10 * day);
	await sql`INSERT INTO lab_pack (id, user_id, minutes, bought_at, expires_at) VALUES
		(${'cs_old_' + t}, ${me.id}, 1200, ${new Date(t - 400 * day)}, ${new Date(t - 35 * day)}),
		(${'cs_new_' + t}, ${me.id}, 1200, ${bought}, ${new Date(bought.getTime() + 365 * day)})`;
	// A lab that ran 90 minutes with no plan minutes left drew 90 minutes from the pack.
	await sql`INSERT INTO environment (user_id, state, ready_at, stopped_at, expires_at, plan_left, plan_until)
		VALUES (${me.id}, 'stopped', ${new Date(t - 3 * 3600_000)}, ${new Date(t - 1.5 * 3600_000)},
			${new Date(t - 1.5 * 3600_000)}, 0, now() + interval '1 day')`;

	await open(page, '/app/settings/billing');
	const until = new Date(bought.getTime() + 365 * day).toLocaleDateString('en-CH', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'Europe/Zurich'
	});
	await expect(page.getByText('18.5 h left in hour packs')).toBeVisible();
	await expect(page.getByText(`18.5 h valid until ${until}`)).toBeVisible();
	await expect(page.getByText(/valid until/)).toHaveCount(1);
	await sql.end();
});

test('a Pro subscriber cannot buy Exam Pass on top', async ({ page }) => {
	const email = `e2e-pro-pass-${Date.now()}@example.test`;
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		await signUp(page, email, `${PASSWORD}-${Date.now()}`);
		const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
		await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
			VALUES (${'sub_' + u.id}, ${u.id}, 'cus_e2e', 'pro', 'active', 1, ${new Date(Date.now() + 20 * 86400_000)})`;
		// The pass starts at once, so its days would run out under Pro.
		const r = await page.request.post('/api/billing/checkout', {
			data: { plan: 'pass' },
			headers: { origin: new URL(page.url()).origin }
		});
		expect(r.status()).toBe(409);
		expect((await r.json()).message).toBe(
			'Pro already includes everything in Exam Pass. Buy the pass once Pro ends.'
		);
	} finally {
		await sql`DELETE FROM "user" WHERE email = ${email}`;
		await sql.end();
	}
});

test('Pro and hour pack checkouts open through Stripe', async ({ page }) => {
	test.skip(!process.env.STRIPE_SECRET_KEY, 'needs the Stripe env of make e2e');
	const email = `e2e-checkout-${Date.now()}@example.test`;
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		await signUp(page, email, `${PASSWORD}-${Date.now()}`);
		// The review page asks for the start at once before Stripe opens.
		await page.goto('/app/checkout?plan=pro&interval=month');
		await expect(page.getByRole('heading', { name: 'Check your purchase' })).toBeVisible();
		const go = page.getByRole('button', { name: 'Continue to payment' });
		await expect(go).toBeDisabled();
		await page.getByRole('checkbox', { name: /I ask KubeLab to start at once/ }).check();
		await expect(go).toBeEnabled();

		const buy = (plan: string, startNow = true) =>
			page.request.post('/api/billing/checkout', {
				data: { plan, interval: 'month', startNow },
				headers: { origin: new URL(page.url()).origin }
			});
		const unticked = await buy('pro', false);
		expect(unticked.status()).toBe(409);
		expect((await unticked.json()).message).toBe(
			'Tick the box to start at once, then continue.'
		);
		// stripe-mock answers every list with one open session: both checkouts expire it first.
		const pro = await buy('pro');
		expect(pro.status(), await pro.text()).toBe(200);
		expect((await pro.json()).url).toBeTruthy();
		const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
		await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
			VALUES (${'sub_' + u.id}, ${u.id}, 'cus_e2e', 'pro', 'active', 1, ${new Date(Date.now() + 20 * 86400_000)})`;
		const hours = await buy('hours');
		expect(hours.status(), await hours.text()).toBe(200);
	} finally {
		await sql`DELETE FROM "user" WHERE email = ${email}`;
		await sql.end();
	}
});

test('back from checkout, the plan cards wait until the purchase shows', async ({ page }) => {
	// Alan has no plan. Stripe sent him back, but the webhook has not landed.
	await login(page, 'new@example.test');
	await open(page, '/app/settings/billing?checkout=done&plan=pass');
	await expect(page.getByText('Your Exam Pass is ready')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Get more lab time' })).toBeHidden();
	await open(page, '/app/settings/billing');
	await expect(page.getByRole('heading', { name: 'Get more lab time' })).toBeVisible();
});

test('every settings page starts level with its menu and marks where it is', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await login(page, 'learner@example.test');
	for (const path of ['profile', 'billing', 'team']) {
		await open(page, `/app/settings/${path}`);
		const menu = page.getByRole('navigation', { name: 'Settings' });
		await expect(menu.locator('[aria-current="page"]')).toHaveAttribute(
			'href',
			`/app/settings/${path}`
		);
		const gap = await menu.evaluate((nav) => {
			const stack = nav.nextElementSibling!.firstElementChild!;
			const first = [...stack.children].find((c) => c.getBoundingClientRect().height > 0)!;
			return first.getBoundingClientRect().top - nav.getBoundingClientRect().top;
		});
		expect(Math.abs(gap), path).toBeLessThan(2);
	}
});
