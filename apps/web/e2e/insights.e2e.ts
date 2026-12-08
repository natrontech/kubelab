import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { axe, login } from './helpers.ts';

// The SQL behind the numbers: src/lib/server/insights.test.ts.
const RUN_POD = 'kubernetes-basics/first-steps/run-pod';

test('an admin reads product insights', async ({ page }) => {
	// An admin of its own: a seed run elsewhere drops the seeded admin's stand-in passkey.
	// The seed has no events: one lab start gives the activity chart a day to show.
	const sql = postgres(process.env.DATABASE_URL!);
	const id = randomUUID();
	const admin = `insights-${id}@example.test`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, role, created_at, updated_at)
		VALUES (${id}, 'Insights admin', ${admin}, true, 'admin', now(), now())`;
	const [e] = await sql`INSERT INTO event (user_id, name, props)
		SELECT id, 'env_start', '{"size":"small"}' FROM "user" WHERE email = 'learner@example.test'
		RETURNING id`;
	// Five learners who started run-pod 8 days ago and left it: enough for the stuck lists.
	const left = Array.from({ length: 5 }, () => randomUUID());
	for (const l of left) {
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${l}, 'Insights learner', ${`insights-${l}@example.test`}, true, now(), now())`;
		await sql`INSERT INTO exercise_progress (user_id, exercise_id, created_at)
			VALUES (${l}, ${RUN_POD}, now() - interval '8 days')`;
	}
	// The Content page renders its table only once an exercise event exists. Without this one,
	// the last step passed only when an earlier file in the same run had written one.
	const [s] = await sql`INSERT INTO event (user_id, name, props, created_at)
		VALUES (${left[0]}, 'exercise_start', jsonb_build_object('exercise', ${RUN_POD}::text),
			now() - interval '8 days')
		RETURNING id`;
	try {
		await read(page, admin);
	} finally {
		await sql`DELETE FROM event WHERE id IN ${sql([e.id, s.id])}`;
		await sql`DELETE FROM "user" WHERE id IN ${sql([id, ...left])}`;
		await sql.end();
	}
});

async function read(page: Page, admin: string) {
	await login(page, admin, '/admin');
	await page
		.getByRole('navigation', { name: 'Admin' })
		.getByRole('link', { name: 'Insights' })
		.click();
	await expect(page).toHaveURL(/\/admin\/insights$/);

	await test.step('funnel, activity and retention for the default 30 days', async () => {
		await expect(page.getByRole('link', { name: '30 days' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		for (const name of ['Funnel', 'Active learners', 'Retention by sign-up week'])
			await expect(page.getByRole('heading', { name })).toBeVisible();
		await page.getByText('Show as a table').click();
		await expect(
			page.getByRole('region', { name: 'Active learners by day' }).getByRole('rowheader')
		).toHaveCount(30);
	});

	await test.step('the range switch changes the days', async () => {
		await page.getByRole('link', { name: '7 days' }).click();
		await expect(page).toHaveURL(/range=7d/);
		// The table stays open across the switch.
		await expect(
			page.getByRole('region', { name: 'Active learners by day' }).getByRole('rowheader')
		).toHaveCount(7);
	});

	await test.step('feature use and stuck exercises, linked to Content', async () => {
		await page.goto('/admin/insights?range=30d');
		await expect(page.getByRole('heading', { name: 'Feature use' })).toBeVisible();
		await page
			.getByRole('region', { name: 'Left after a week' })
			.getByRole('link', { name: 'Run a Pod with kubectl run' })
			.click();
		await expect(page).toHaveURL(`/admin/content#ex-${RUN_POD}`);
		await expect(page.locator(`[id="ex-${RUN_POD}"]`)).toBeInViewport();
	});

	await test.step('the page fits a phone', async () => {
		await page.goto('/admin/insights');
		await page.setViewportSize({ width: 390, height: 800 });
		await expect
			.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
			.toBe(390);
	});

	await axe(page, '/admin/insights?range=90d');
}
