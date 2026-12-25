// Narrowed Free (opens() in src/lib/plans.ts): new accounts get the first modules of each
// course while PRICING has week.once and FREE_NARROW_FROM is set. Older accounts keep the old
// Free. CI has neither, so these run only with a test-local switch:
// PRICING='{"pro":{...},"week":{"once":1,"currency":"CHF"}}' FREE_NARROW_FROM=2026-01-01 (a dummy price)
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login, narrowFree, open } from './helpers.ts';

const sql = postgres(
	process.env.DATABASE_URL ?? 'postgres://kubelab:kubelab@127.0.0.1:55433/kubelab',
	{ onnotice: () => {}, max: 1 }
);
test.afterAll(() => sql.end());

const basics = 'kubernetes-basics';
const free = [
	...[
		'get-kubectl-version',
		'get-clusterinfo',
		'get-pod-info',
		'get-pod-info2',
		'create-namespace',
		'delete-namespace'
	].map((e) => `${basics}/introduction/${e}`),
	...['run-pod', 'run-pod-2', 'run-pod-3', 'edit-pod', 'edit-pod-2', 'get-pod'].map(
		(e) => `${basics}/first-steps/${e}`
	)
];
const wall = `${basics}/deploy-and-scale/create-deploy`;

async function account(created: Date) {
	const id = randomUUID();
	const email = `narrow-${id}@example.test`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'Narrow test', ${email}, true, ${created}, ${created})`;
	return { id, email };
}

test.describe('narrowed Free', () => {
	test.skip(!narrowFree, 'needs PRICING with week.once and FREE_NARROW_FROM');

	test('a new account meets the lock at Kubernetes basics module 3', async ({ page }) => {
		const u = await account(new Date());
		await login(page, u.email, `/app/courses/${basics}`);
		const chapter = (n: RegExp) => page.getByRole('heading', { level: 2, name: n });
		await expect(chapter(/^First steps Free/)).toBeVisible();
		await expect(chapter(/^Locked: Deploy and scale Pro/)).toBeVisible();
		// The free modules continue as usual, the Week Pass and Pro sit under the button.
		await expect(page.getByRole('link', { name: /^Get 7 days for / }).first()).toHaveAttribute(
			'class',
			/plausible-event-plan=week plausible-event-position=chapter-list/
		);
		await expect(page.getByRole('link', { name: /^Pro, .+ a month$/ }).first()).toHaveAttribute(
			'class',
			/plausible-event-plan=pro plausible-event-position=chapter-list/
		);

		// Module 2 opens, module 3 leads back to the course page and counts as a wall.
		await open(page, `/app/learn/${free[11]}`);
		await expect(page).toHaveURL(new RegExp(`/app/learn/${free[11]}$`));
		await page.goto(`/app/learn/${wall}`);
		await page.waitForURL(`**/app/courses/${basics}`);
		const walls = async () =>
			(
				await sql<{ wall: string }[]>`SELECT props->>'wall' AS wall FROM event
					WHERE user_id = ${u.id} AND name = 'paywall_view' ORDER BY wall`
			).map((w) => w.wall);
		await expect.poll(walls).toEqual(['course_page', 'locked_exercise']);

		// Both free modules solved: the Continue card names the wall, not a link past it.
		for (const ex of free)
			await sql`INSERT INTO exercise_progress (user_id, exercise_id, checks_passed, checks_total, created_at, completed_at)
				VALUES (${u.id}, ${ex}, 1, 1, now(), now())
				ON CONFLICT (user_id, exercise_id) DO UPDATE SET completed_at = now()`;
		await open(page, '/app');
		await expect(
			page.getByRole('heading', { name: 'Locked: Create a Deployment' })
		).toBeVisible();
		await expect(
			page.locator('a[href="/app/checkout?plan=pro"][class*="position=continue-wall"]')
		).toBeVisible();
		await expect(page.locator(`a[href="/app/learn/${wall}"]`)).toHaveCount(0);
		// The course card names the free part and what Pro adds.
		const card = page
			.getByRole('heading', { level: 3, name: 'Kubernetes basics' })
			.locator('..');
		await expect(card).toContainText('Modules 1 to 2 free');
		await expect(card).toContainText('The rest opens with Pro');
	});

	test('an account from before the switch keeps the old Free', async ({ page }) => {
		const u = await account(new Date('2025-06-01T00:00:00Z'));
		await login(page, u.email, `/app/learn/${wall}`);
		await expect(page).toHaveURL(new RegExp(`/app/learn/${wall}$`));
		await open(page, `/app/courses/${basics}`);
		await expect(page.getByRole('heading', { level: 2, name: /^Locked:/ })).toHaveCount(0);
		await expect(
			page.getByRole('heading', { level: 2, name: /^Deploy and scale/ })
		).toBeVisible();
	});

	test('a visitor sees the free modules on the public course page', async ({ page }) => {
		await page.goto(`/courses/${basics}`);
		await expect(page.getByText('Free modules: 2 of 14.')).toBeVisible();
		await expect(
			page.getByRole('heading', { level: 2, name: /Deploy and scale/ })
		).toContainText('Not in Free');
		// The course list names the free modules beside the lock.
		await page.goto('/courses');
		const card = (title: string) =>
			page.getByRole('main').getByRole('link').filter({ hasText: title });
		await expect(card('Kubernetes basics')).toContainText('Modules 1 to 2 free, then Pro');
		await expect(card('Kubernetes security')).toContainText('Module 1 free, then Pro');
	});
});
