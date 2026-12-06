import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { login, open } from './helpers.ts';

/** WCAG 2.2 A and AA rules that axe can decide on its own. */
async function audit(page: Page, path: string) {
	// The hero terminal fades its lines in on a loop: axe would measure them mid-fade.
	// Under reduced motion every line shows its final colours.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	// An error page would pass the audit and hide the page it stands for.
	expect((await page.goto(path))?.status(), path).toBe(200);
	await page.waitForLoadState('networkidle');
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
		.analyze();
	const found = violations.map(
		(v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`
	);
	expect(found, path).toEqual([]);
}

for (const path of [
	'/',
	'/pricing',
	'/workshops',
	'/newsletter',
	'/courses',
	'/ckad',
	'/cka',
	'/de',
	'/de/courses',
	'/courses/kubernetes-basics',
	'/courses/kubernetes-basics/first-steps/run-pod',
	'/help',
	'/help/getting-started',
	'/join',
	'/join/DEMO-2026',
	'/forgot-password',
	'/changelog',
	'/login',
	'/signup',
	'/de/login',
	'/de/signup',
	'/legal/privacy'
]) {
	test(`${path} has no axe violations`, ({ page }) => audit(page, path));
}

test('the learner app has no axe violations', async ({ page }) => {
	await login(page, 'learner@example.test');
	for (const path of [
		'/app',
		'/app/courses',
		'/app/courses/kubernetes-basics',
		'/app/exams',
		'/app/exams/kubernetes',
		'/app/settings/account',
		'/app/settings/billing',
		'/app/settings/profile',
		'/app/settings/security',
		'/app/settings/notifications',
		// The exercise player, before the lab is ready.
		'/app/learn/kubernetes-basics/first-steps/run-pod',
		// The seeded workshop, as a member.
		'/join/DEMO-2026'
	])
		await audit(page, path);
	// The public page of the seeded Linux basics certificate.
	await open(page, '/app/courses/linux-basics');
	const certificate = await page.locator('a[href^="/c/"]').first().getAttribute('href');
	await audit(page, certificate!);
});

test('the exam result page has no axe violations', async ({ page }) => {
	const sql = postgres(process.env.DATABASE_URL!);
	// A finished attempt with a passed, a partial and an untouched task.
	const [a] =
		await sql`INSERT INTO exam_attempt (user_id, exam_id, seed, state, deadline_at, finished_at, score, passed)
		SELECT id, 'kubernetes', 1, 'finished', now() - interval '1 minute', now() - interval '1 minute', 56, false
		FROM "user" WHERE email = 'learner@example.test' RETURNING id`;
	try {
		await sql`INSERT INTO exam_task (attempt_id, position, exercise_id, checks_passed, checks_total) VALUES
			(${a.id}, 1, 'kubernetes-basics/first-steps/run-pod', 3, 3),
			(${a.id}, 2, 'kubernetes-basics/first-steps/edit-pod', 1, 3),
			(${a.id}, 3, 'kubernetes-basics/deploy-and-scale/create-deploy', 0, 3)`;
		await login(page, 'learner@example.test');
		await audit(page, `/app/exams/kubernetes/${a.id}/result`);
	} finally {
		await sql`DELETE FROM exam_attempt WHERE id = ${a.id}`;
		await sql.end();
	}
});

test('the trainer pages have no axe violations', async ({ page }) => {
	await login(page, 'teacher@example.test');
	await audit(page, '/app/settings/team');
	await audit(page, '/app/teach');
	// The seeded workshop's console: a long participant table that scrolls.
	const console = await page
		.locator('a[href^="/app/teach/"]:not([href*="/slides/"])')
		.first()
		.getAttribute('href');
	await audit(page, console!);
	await audit(page, '/app/teach/slides/kubernetes-basics');
});
