import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login, open, signUp } from './helpers.ts';

const DAY = 86400_000;

test('a team past 100 members still invites and seats people', async ({ page, browser }) => {
	test.setTimeout(90_000);
	const t = Date.now();
	const owner = `e2e-big-${t}@example.test`;
	await signUp(page, owner);
	const sql = postgres(process.env.DATABASE_URL!);
	const [me] = await sql`SELECT id FROM "user" WHERE email = ${owner}`;
	const org = `e2e-big-${t}`;
	const ids = Array.from({ length: 99 }, (_, i) => `${org}-u${i}`);
	const now = new Date();
	try {
		await sql`INSERT INTO organization (id, name, slug, created_at) VALUES (${org}, 'E2E big team', ${org}, now())`;
		await sql`INSERT INTO subscription (id, organization_id, stripe_customer_id, plan, status, seats, current_period_end)
			VALUES (${'sub_' + org}, ${org}, 'cus_e2e', 'team', 'active', 250, now() + interval '30 days')`;
		await sql`INSERT INTO member (id, organization_id, user_id, role, created_at)
			VALUES (${org + '-o'}, ${org}, ${me.id}, 'owner', now() - interval '1 day')`;
		// 100 members with the owner, and 100 open invites: Better Auth's defaults.
		await sql`INSERT INTO "user" ${sql(
			ids.map((id) => ({
				id,
				name: 'E2E member',
				email: `${id}@example.test`,
				email_verified: true,
				created_at: now,
				updated_at: now
			}))
		)}`;
		await sql`INSERT INTO member ${sql(
			ids.map((id) => ({
				id: `${id}-m`,
				organization_id: org,
				user_id: id,
				role: 'member',
				created_at: now
			}))
		)}`;
		await sql`INSERT INTO invitation ${sql(
			Array.from({ length: 100 }, (_, i) => ({
				id: `${org}-i${i}`,
				organization_id: org,
				email: `${org}-i${i}@example.test`,
				role: 'member',
				status: 'pending',
				expires_at: new Date(t + DAY),
				created_at: now,
				inviter_id: me.id
			}))
		)}`;

		const guest = `e2e-big-guest-${t}@example.test`;
		await open(page, '/app/settings/team');
		await page.getByLabel('Email', { exact: true }).fill(guest);
		await page.getByRole('button', { name: 'Send invite' }).click();
		await expect(page.getByText(`Invite sent to ${guest}`)).toBeVisible();

		const [inv] = await sql`SELECT id FROM invitation WHERE email = ${guest}`;
		const other = await browser.newContext();
		const p2 = await other.newPage();
		await signUp(p2, guest);
		await open(p2, `/app/team/accept/${inv.id}`);
		await p2.getByRole('button', { name: 'Accept invite' }).click();
		await p2.waitForURL('**/app');
		await other.close();
		expect(
			await sql`SELECT 1 FROM member m JOIN "user" u ON u.id = m.user_id
				WHERE m.organization_id = ${org} AND u.email = ${guest}`
		).toHaveLength(1);
	} finally {
		await sql`DELETE FROM subscription WHERE id = ${'sub_' + org}`;
		await sql`DELETE FROM organization WHERE id = ${org}`;
		await sql`DELETE FROM "user" WHERE id IN ${sql(ids)}`;
		await sql.end();
	}
});

test('a member who also owns an empty team still sees and leaves the team they are in', async ({
	page
}) => {
	const t = Date.now();
	const email = `e2e-two-teams-${t}@example.test`;
	await signUp(page, email);
	const sql = postgres(process.env.DATABASE_URL!);
	const [me] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const [demo] = await sql`SELECT id FROM organization WHERE slug = 'demo-corp'`;
	const own = `e2e-own-${t}`;
	try {
		await sql`INSERT INTO member (id, organization_id, user_id, role, created_at)
			VALUES (${crypto.randomUUID()}, ${demo.id}, ${me.id}, 'member', now())`;
		// An abandoned Team checkout leaves a team of one's own without a plan.
		await sql`INSERT INTO organization (id, name, slug, created_at) VALUES (${own}, 'E2E own team', ${own}, now())`;
		await sql`INSERT INTO member (id, organization_id, user_id, role, created_at)
			VALUES (${own + '-o'}, ${own}, ${me.id}, 'owner', now())`;

		await open(page, '/app/settings/team');
		await expect(page.getByText('E2E own team has no plan yet')).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Demo Corp' })).toBeVisible();
		await page.getByRole('button', { name: 'Leave team' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Leave team' }).click();
		await expect(page.getByText('You left the team.')).toBeVisible();
		expect(
			await sql`SELECT 1 FROM member WHERE user_id = ${me.id} AND organization_id = ${demo.id}`
		).toHaveLength(0);
	} finally {
		await sql`DELETE FROM organization WHERE id = ${own}`;
		await sql`DELETE FROM member WHERE user_id = ${me.id}`;
		await sql.end();
	}
});

test('a team member who still pays for Pro is told so', async ({ page }) => {
	const t = Date.now();
	const email = `e2e-pro-team-${t}@example.test`;
	await signUp(page, email);
	const sql = postgres(process.env.DATABASE_URL!);
	const [me] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const org = `e2e-pro-team-${t}`;
	try {
		await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
			VALUES (${'sub_' + t}, ${me.id}, 'cus_e2e', 'pro', 'active', 1, now() + interval '300 days')`;
		await sql`INSERT INTO organization (id, name, slug, created_at) VALUES (${org}, 'E2E Pro team', ${org}, now())`;
		await sql`INSERT INTO subscription (id, organization_id, stripe_customer_id, plan, status, seats, current_period_end)
			VALUES (${'sub_' + org}, ${org}, 'cus_e2e', 'team', 'active', 5, now() + interval '30 days')`;
		await sql`INSERT INTO member (id, organization_id, user_id, role, created_at)
			VALUES (${org + '-m'}, ${org}, ${me.id}, 'member', now())`;

		await open(page, '/app/settings/billing');
		await expect(page.getByText('Your team pays for this plan.')).toBeVisible();
		await expect(
			page.getByText(/Your own Pro (still renews|ends|is paid until)/)
		).toBeVisible();
	} finally {
		await sql`DELETE FROM subscription WHERE id IN (${'sub_' + t}, ${'sub_' + org})`;
		await sql`DELETE FROM organization WHERE id = ${org}`;
		await sql.end();
	}
});

test('an hour pack bought without a plan of its own opens Manage billing', async ({ page }) => {
	const t = Date.now();
	const email = `e2e-pack-only-${t}@example.test`;
	await signUp(page, email);
	const sql = postgres(process.env.DATABASE_URL!);
	const [me] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	await sql`INSERT INTO lab_pack (id, user_id, minutes, bought_at, expires_at, payment_intent, customer)
		VALUES (${'cs_only_' + t}, ${me.id}, 1200, now(), now() + interval '365 days', 'pi_e2e', 'cus_e2e')`;
	await open(page, '/app/settings/billing');
	await expect(page.getByRole('button', { name: 'Manage billing' })).toBeVisible();
	await sql.end();
});

test('back from an hour-pack checkout, the page shows the pack once it lands', async ({ page }) => {
	const t = Date.now();
	const email = `e2e-pack-back-${t}@example.test`;
	await signUp(page, email);
	const sql = postgres(process.env.DATABASE_URL!);
	const [me] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const session = `cs_back_${t}`;
	await open(
		page,
		`/app/settings/billing?checkout=done&plan=hours&since=${Math.floor(t / 1000)}`
	);
	await expect(page.getByText(/lab hours added/)).toBeVisible();
	const soon = page.getByText('It shows here within a few seconds.');
	await expect(soon).toBeVisible();
	await expect(page.getByText(/h left in hour packs/)).toBeHidden();
	// A broken link shows the page, not an error.
	await open(page, '/app/settings/billing?checkout=done&plan=hours&since=Infinity');
	await expect(page.getByText(/lab hours added/)).toBeVisible();
	await open(
		page,
		`/app/settings/billing?checkout=done&plan=hours&since=${Math.floor(t / 1000)}`
	);
	// The webhook lands after the page loaded.
	await sql`INSERT INTO lab_pack (id, user_id, minutes, bought_at, expires_at, payment_intent)
		VALUES (${session}, ${me.id}, 1200, now(), now() + interval '365 days', 'pi_e2e')`;
	await expect(page.getByText('20 h left in hour packs')).toBeVisible({ timeout: 10_000 });
	// The pack shows: the banner no longer says that it will.
	await expect(soon).toBeHidden();
	await expect(page.getByText('Payment received.', { exact: true })).toBeVisible();
	await sql.end();
});

test('the team card says whether that team covers you, not another team you run', async ({
	page
}) => {
	const t = Date.now();
	const email = `e2e-cover-${t}@example.test`;
	await signUp(page, email);
	const sql = postgres(process.env.DATABASE_URL!);
	const [me] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const [own, other] = [`e2e-cover-own-${t}`, `e2e-cover-other-${t}`];
	try {
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${other}, 'E2E owner', ${other + '@example.test'}, true, now(), now())`;
		await sql`INSERT INTO organization (id, name, slug, created_at) VALUES
			(${own}, 'E2E own paid team', ${own}, now()), (${other}, 'E2E full team', ${other}, now())`;
		// The user runs a paid team, and is a plain member of a team whose one seat is taken.
		await sql`INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES
			(${own + '-o'}, ${own}, ${me.id}, 'owner', now()),
			(${other + '-o'}, ${other}, ${other}, 'owner', now() - interval '1 day'),
			(${other + '-m'}, ${other}, ${me.id}, 'member', now())`;
		await sql`INSERT INTO subscription (id, organization_id, stripe_customer_id, plan, status, seats, current_period_end) VALUES
			(${'sub_' + own}, ${own}, 'cus_e2e', 'team', 'active', 5, now() + interval '30 days'),
			(${'sub_' + other}, ${other}, 'cus_e2e', 'team', 'active', 1, now() + interval '30 days')`;

		await open(page, '/app/settings/team');
		await expect(page.getByRole('heading', { name: 'E2E full team' })).toBeVisible();
		await expect(page.getByText('The team plan has no seat for you right now')).toBeVisible();
		// A second seat is theirs.
		await sql`UPDATE subscription SET seats = 2 WHERE id = ${'sub_' + other}`;
		await open(page, '/app/settings/team');
		await expect(page.getByText('The team plan gives you everything in Pro.')).toBeVisible();
	} finally {
		await sql`DELETE FROM subscription WHERE id IN (${'sub_' + own}, ${'sub_' + other})`;
		await sql`DELETE FROM organization WHERE id IN (${own}, ${other})`;
		await sql`DELETE FROM "user" WHERE id = ${other}`;
		await sql.end();
	}
});

test('a long invited address shows in full on a phone', async ({ page }) => {
	const t = Date.now();
	const email = `maximiliane.alexandra.von-hohenzollern-${t}@verwaltung.kanton-bern.example.ch`;
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		await sql`INSERT INTO invitation (id, organization_id, email, role, status, expires_at, inviter_id)
			SELECT ${`inv-${t}`}, o.id, ${email}, 'member', 'pending', now() + interval '2 days', u.id
			FROM organization o, "user" u WHERE o.slug = 'demo-corp' AND u.email = 'teacher@example.test'`;
		await page.setViewportSize({ width: 375, height: 800 });
		await login(page, 'teacher@example.test');
		await open(page, '/app/settings/team');
		// Cut off before the @, two invites from one company look the same next to Withdraw.
		const shown = page.getByText(email, { exact: true });
		await expect(shown).toBeVisible();
		expect(await shown.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
	} finally {
		await sql`DELETE FROM invitation WHERE id = ${`inv-${t}`}`;
		await sql.end();
	}
});
