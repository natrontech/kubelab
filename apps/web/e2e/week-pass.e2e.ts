// The Week Pass (plans.week, ADR 0027): hidden until PRICING has week.once. CI has no price, so
// these run only with a local PRICING. The chapter wall also needs FREE_NARROW_FROM.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { login, narrowFree, open, weekForSale } from './helpers.ts';

const sql = postgres(
	process.env.DATABASE_URL ?? 'postgres://kubelab:kubelab@127.0.0.1:55433/kubelab',
	{ onnotice: () => {}, max: 1 }
);
test.afterAll(() => sql.end());

const DAY = 86_400_000;
const basics = 'kubernetes-basics';
const tagged = (plan: string, position: string) =>
	new RegExp(
		`plausible-event-name=Choose\\+plan plausible-event-plan=${plan} plausible-event-position=${position}`
	);

/** A new account, or with `old` one from before FREE_NARROW_FROM: it keeps today's Free. */
async function account(old = false) {
	const id = randomUUID();
	const email = `week-${id}@example.test`;
	const at = old ? new Date('2020-01-01T00:00:00Z') : new Date();
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'Week test', ${email}, true, ${at}, ${at})`;
	return { id, email };
}
/** A Week Pass row as the checkout event writes it, `left` ms before it ends. */
const week = (userId: string, left: number) =>
	sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end, updated_at)
		VALUES (${`pass_cs_${randomUUID()}`}, ${userId}, 'cus_e2e', 'week', 'paid', 1,
			${new Date(Date.now() + left)}, ${new Date(Date.now() + left - 7 * DAY)})`;

/** A faked running lab on Free and a check that passes: CI has no lab plane. */
async function fakeLab(page: Page) {
	await page.route('**/api/env', (r) => {
		const now = new Date().toISOString();
		return r.fulfill({
			json: {
				env: {
					id: 'e2e-env',
					state: 'ready',
					size: 'small',
					expiresAt: new Date(Date.now() + 3600_000).toISOString(),
					requestedAt: now,
					readyAt: now,
					idleMinutes: 0,
					queue: 0
				},
				lastError: null,
				terminal: { url: 'ws://localhost/e2e-term', token: 't' },
				plan: {
					id: 'free',
					name: 'Free',
					once: true,
					minutesTotal: 120,
					minutesUsed: 60,
					sizes: ['small'],
					packs: false
				}
			}
		});
	});
	await page.route('**/api/exercise/**', (r) =>
		r.fulfill({
			json: r.request().url().endsWith('/check')
				? { results: [{ title: 'ok', passed: true }], total: 1, passed: 1 }
				: {}
		})
	);
	await page.routeWebSocket(/e2e-term/, (ws) => ws.send('kubelab:~# '));
}

test.describe('Week Pass', () => {
	test.skip(!weekForSale, 'needs PRICING with week.once');

	test('the chapter-end wall offers it first, and "Not now" shrinks it for good', async ({
		page
	}) => {
		test.skip(!narrowFree, 'needs FREE_NARROW_FROM too');
		const u = await account();
		await fakeLab(page);
		// The last exercise of the free modules: the next one is locked.
		await login(page, u.email, `/app/learn/${basics}/first-steps/get-pod`);
		const footer = page.locator('#task footer');
		await footer.getByRole('button', { name: /^Check/ }).click();
		const get = footer.getByRole('link', { name: /^Get 7 days for / });
		await expect(get).toHaveAttribute('href', '/app/checkout?plan=week');
		await expect(get).toHaveClass(tagged('week', 'chapter-wall'));
		const pro = footer.getByRole('link', { name: /^Pro, .+ a month$/ });
		await expect(pro).toHaveAttribute('href', '/app/checkout?plan=pro');
		await expect(pro).toHaveClass(tagged('pro', 'chapter-wall'));
		await expect(footer).toContainText(
			'You finished the free modules. Next: Deploy and scale.'
		);
		await expect
			.poll(
				async () =>
					(
						await sql`SELECT 1 FROM event WHERE user_id = ${u.id} AND name = 'paywall_view'
							AND props->>'wall' = 'chapter_end'`
					).length
			)
			.toBe(1);

		await footer.getByRole('button', { name: 'Not now' }).click();
		await expect(footer.getByRole('link', { name: /^Get 7 days/ })).toHaveCount(0);
		await expect(footer.getByRole('link', { name: 'Back to course' })).toHaveAttribute(
			'href',
			`/app/courses/${basics}`
		);
		await expect(footer).toContainText('The next module needs a paid plan.');
		// Kept in the user preferences: the offer does not come back.
		await expect
			.poll(
				async () =>
					(
						await sql`SELECT onboarding->'dismissed' AS d FROM user_pref WHERE user_id = ${u.id}`
					)[0].d
			)
			.toEqual(['chapter_end']);
		await page.reload();
		await footer.getByRole('button', { name: /^Check/ }).click();
		await expect(footer.getByRole('link', { name: 'Back to course' })).toBeVisible();
		await expect(footer.getByRole('link', { name: /^Get 7 days/ })).toHaveCount(0);
	});

	test("an account on today's Free gets it at the end of the free exercise", async ({ page }) => {
		const u = await account(true);
		await fakeLab(page);
		await login(page, u.email, '/app/learn/kubernetes-advanced/autoscaling/create-hpa');
		const footer = page.locator('#task footer');
		await footer.getByRole('button', { name: /^Check/ }).click();
		const get = footer.getByRole('link', { name: /^Get 7 days for / });
		await expect(get).toHaveAttribute('href', '/app/checkout?plan=week');
		await expect(get).toHaveClass(tagged('week', 'exercise-wall'));
		await expect(footer.getByRole('link', { name: /^Pro, .+ a month$/ })).toHaveClass(
			tagged('pro', 'exercise-wall')
		);
		await expect(footer).toContainText('This was the free exercise of this course.');
	});

	test('the review page names the 7 days and the 15 hours', async ({ page }) => {
		const u = await account();
		await login(page, u.email, '/app/checkout?plan=week');
		await expect(page.getByRole('heading', { name: 'Check your purchase' })).toBeVisible();
		await expect(page.getByText('Every course for 7 days')).toBeVisible();
		await expect(page.getByText('15 lab hours for the week')).toBeVisible();
		await page.getByRole('checkbox', { name: /I ask KubeLab to start at once/ }).check();
		await expect(page.getByRole('button', { name: 'Continue to payment' })).toBeEnabled();

		// A second one queues behind the running one.
		await week(u.id, 3 * DAY);
		await open(page, '/app/checkout?plan=week');
		await expect(
			page.getByText(/Your new Week Pass starts when the current one ends/)
		).toBeVisible();
		// Pro during a Week Pass starts at once; the Week Pass days run on under it.
		await open(page, '/app/checkout?plan=pro');
		await expect(
			page.getByText(/Pro starts now\. The days of your Week Pass keep running/)
		).toBeVisible();
	});

	test('checkout sells it once to Free, never over Pro or after a refund', async ({ page }) => {
		test.skip(!process.env.STRIPE_SECRET_KEY, 'needs the Stripe env of make e2e');
		const u = await account();
		await login(page, u.email, '/app/checkout?plan=week');
		const buy = () =>
			page.request.post('/api/billing/checkout', {
				data: { plan: 'week', startNow: true },
				headers: { origin: new URL(page.url()).origin }
			});
		const ok = await buy();
		expect(ok.status(), await ok.text()).toBe(200);
		expect((await ok.json()).url).toBeTruthy();

		await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
			VALUES (${`pass_cs_${randomUUID()}`}, ${u.id}, 'cus_e2e', 'week', 'refunded', 1, now())`;
		const refunded = await buy();
		expect(refunded.status()).toBeGreaterThanOrEqual(400);
		expect((await refunded.json()).message).toMatch(
			/ended by a refund, a withdrawal or a dispute/
		);

		const v = await account();
		await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
			VALUES (${`sub_${v.id}`}, ${v.id}, 'cus_e2e', 'pro', 'active', 1, ${new Date(Date.now() + 20 * DAY)})`;
		await login(page, v.email, '/app/checkout?plan=week');
		const pro = await buy();
		expect(pro.status()).toBeGreaterThanOrEqual(400);
		expect((await pro.json()).message).toMatch(/already/);
	});

	test('a running Week Pass opens chapter 3 and warns in its last 2 days', async ({ page }) => {
		const u = await account();
		await week(u.id, 1.5 * DAY);
		const locked = `${basics}/deploy-and-scale/create-deploy`;
		await login(page, u.email, `/app/learn/${locked}`);
		await expect(page).toHaveURL(new RegExp(`/app/learn/${locked}$`));

		await open(page, '/app');
		const card = page.getByRole('region', { name: /^Your Week Pass ends on / });
		await expect(card).toBeVisible();
		await expect(card.getByRole('link', { name: 'Get Pro' })).toHaveClass(
			tagged('pro', 'week-ending')
		);
		await expect(card.getByRole('link', { name: /^Another week for / })).toHaveAttribute(
			'href',
			'/app/checkout?plan=week'
		);
		await card.getByRole('button', { name: 'Hide this' }).click();
		await expect(card).toBeHidden();
		await expect
			.poll(
				async () =>
					(
						await sql`SELECT onboarding->'dismissed' AS d FROM user_pref WHERE user_id = ${u.id}`
					)[0].d
			)
			.toEqual(['week_ending']);
		await open(page, '/app');
		await expect(page.getByRole('region', { name: /^Your Week Pass ends on / })).toHaveCount(0);

		// Billing: the pass's own hours, and hour packs stay on sale for it.
		await open(page, '/app/settings/billing');
		await expect(page.getByText(/^Ends with this pass on /)).toBeVisible();
		await expect(page.locator('a[href="/app/checkout?plan=hours"]')).toHaveCount(1);
	});

	test('Billing sells no hour pack on Free while the Week Pass is for sale', async ({ page }) => {
		const u = await account();
		await login(page, u.email, '/app/settings/billing');
		await expect(page.getByRole('heading', { name: 'Lab hours' })).toBeVisible();
		await expect(page.locator('a[href="/app/checkout?plan=hours"]')).toHaveCount(0);
		await expect(page.locator('a[href="/app/checkout?plan=week"]').first()).toBeVisible();
	});
});
