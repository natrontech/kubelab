import { expect, test, type Locator, type Page } from '@playwright/test';
import postgres from 'postgres';
import { axe as audit, login, open } from './helpers.ts';

for (const path of [
	'/',
	'/pricing',
	'/workshops',
	'/newsletter',
	'/courses',
	'/ckad',
	'/cka',
	'/cks',
	'/de',
	'/de/courses',
	'/de/courses/kubernetes-basics',
	'/de/pricing',
	'/de/workshops',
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
	'/legal/privacy',
	'/de/legal/terms'
]) {
	test(`${path} has no axe violations`, ({ page }) => audit(page, path));
}

// On a phone, wide tables scroll sideways: the scroll area needs keyboard focus.
test.describe('on a phone', () => {
	test.use({ viewport: { width: 375, height: 800 }, isMobile: true, hasTouch: true });
	for (const path of ['/', '/pricing', '/workshops', '/de/pricing'])
		test(`${path} has no axe violations`, ({ page }) => audit(page, path));
	// Its hero shows the Continue button and "Up next" on a tinted background only here.
	test('a course page has no axe violations', async ({ page }) => {
		await login(page, 'learner@example.test');
		await audit(page, '/app/courses/kubernetes-basics');
	});
});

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

// The first Tab offers a skip link, and the Tab after it lands in <main>, past the header.
async function skips(page: Page, name: RegExp) {
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name })).toBeFocused();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Tab');
	expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
}

test('a skip link jumps past the header', async ({ page }) => {
	for (const [path, name] of [
		['/', /^Skip to content$/],
		['/de/pricing', /^Zum Inhalt springen$/]
	] as const) {
		await open(page, path);
		await skips(page, name);
	}
	await login(page, 'learner@example.test');
	await open(page, '/app/exams');
	await skips(page, /^Skip to content$/);
});

test('the hidden skip link leaves no trace at the top of the page', async ({ page }) => {
	await open(page, '/pricing');
	const strip = () => page.screenshot({ clip: { x: 0, y: 0, width: 240, height: 12 } });
	const before = await strip();
	await page
		.getByRole('link', { name: 'Skip to content' })
		.evaluate((e) => (e.style.display = 'none'));
	expect(before.equals(await strip())).toBe(true);
});

// Windows high contrast drops backgrounds and shadows. Buttons, the selected toggle, the
// featured plan and progress bars drew their edges with them and read as plain text.
test('buttons, selected toggles and meters keep an edge in forced colors', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' });
	const edge = (l: Locator) =>
		l.first().evaluate((e) => {
			const s = getComputedStyle(e);
			return { border: s.borderTopWidth, outline: s.outlineStyle };
		});
	await open(page, '/login');
	const signIn = page.getByRole('button', { name: 'Sign in', exact: true });
	expect(await edge(signIn)).toMatchObject({ border: '1px' });
	await open(page, '/');
	expect(await edge(page.getByRole('tab', { selected: true }))).toMatchObject({
		outline: 'solid'
	});
	// The plans need prices, which only the Stripe env of make e2e has.
	if (process.env.STRIPE_SECRET_KEY) {
		await open(page, '/pricing');
		const toggle = page.locator('[aria-pressed="true"]');
		expect(await edge(toggle)).toMatchObject({ outline: 'solid' });
		const featured = page.locator('div.on-dark', { hasText: 'Recommended' });
		expect(await edge(featured)).toMatchObject({ border: '1px' });
	}
	await login(page, 'learner@example.test');
	await open(page, '/app');
	expect(await edge(page.locator('.meter'))).toMatchObject({ border: '1px' });
	expect(await edge(page.locator('[aria-current="page"]'))).toMatchObject({ outline: 'solid' });
});
