import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login, signUp } from './helpers.ts';

test('the continue card shows how far its course is', async ({ page }) => {
	await login(page, 'learner@example.test');
	const bar = page.getByRole('progressbar', { name: /^Kubernetes basics progress$/ });
	await expect(bar).toBeVisible();
	const [done, total] = [
		Number(await bar.getAttribute('aria-valuenow')),
		Number(await bar.getAttribute('aria-valuemax'))
	];
	expect(total).toBeGreaterThan(done);
	// The same count as the course card below it.
	await expect(page.getByText(`${done}/${total} solved`)).toHaveCount(2);
});

test('a new learner reads what each progress number means and what comes next', async ({
	page
}) => {
	await signUp(page, `e2e-progress-${Date.now()}@example.test`);
	const progress = page.getByRole('region', { name: 'Your progress' });
	// One place for the numbers: no bare row of them next to the greeting.
	for (const label of ['Solved', 'Streak', 'Badges']) {
		await expect(page.getByText(label, { exact: true })).toHaveCount(1);
		await expect(progress.getByText(label, { exact: true })).toBeVisible();
	}
	await expect(progress.getByText('Each solved exercise earns XP.')).toBeVisible();
	await expect(
		progress.getByText('A day counts when you solve an exercise. Solve one today to start.')
	).toBeVisible();
	await expect(progress.getByText('Next badge: First steps, 1 to go.')).toBeVisible();
	// Every count badge is in view before it is earned.
	await expect(
		progress.getByRole('list', { name: 'Badges' }).getByText('not earned yet')
	).toHaveCount(3);
	const solved = progress.getByRole('link', {
		name: /^Solved 0 of \d+ exercises See your courses$/
	});
	await solved.click();
	await expect(page).toHaveURL(/\/app#courses$/);
	await page.setViewportSize({ width: 375, height: 800 });
	await expect(progress.getByText('Next badge: First steps, 1 to go.')).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test('the next badge counts down from the solved exercises', async ({ page }) => {
	await login(page, 'learner@example.test');
	const progress = page.getByRole('region', { name: 'Your progress' });
	const name = await progress
		.getByRole('link', { name: /^Solved \d+ of \d+ exercises/ })
		.textContent();
	const solved = Number(name!.match(/(\d+) of/)![1]);
	// The seed solves 20: past 10 exercises, not yet at 50.
	expect(solved).toBeGreaterThanOrEqual(10);
	await expect(
		progress.getByText(`Next badge: 50 exercises, ${50 - solved} to go.`)
	).toBeVisible();
	const badges = progress.getByRole('list', { name: 'Badges' }).getByRole('listitem');
	for (const b of ['First steps', '10 exercises', 'Finished Linux basics'])
		await expect(badges.filter({ hasText: b })).not.toContainText('not earned');
	await expect(badges.filter({ hasText: '50 exercises' })).toContainText('not earned yet');
});

test('the course page continues where the dashboard does', async ({ page }) => {
	await login(page, 'learner@example.test');
	// The learner left an exercise open further down the course than the first unsolved one.
	// The continue card, not the Open lab link of a running lab.
	const card = page
		.locator('a[href^="/app/learn/"]')
		.filter({ has: page.getByRole('heading') })
		.first();
	const href = await card.getAttribute('href');
	const title = await card.getByRole('heading').textContent();
	await page.goto('/app/courses/kubernetes-basics');
	await expect(page.getByRole('link', { name: 'Continue', exact: true })).toHaveAttribute(
		'href',
		href!
	);
	await expect(page.getByText(`Up next: ${title}`).filter({ visible: true })).toBeVisible();
	// On a phone the hero says it too: the progress card comes after every module there.
	await page.setViewportSize({ width: 375, height: 800 });
	const hero = page.locator('header').filter({ has: page.getByRole('heading', { level: 1 }) });
	await expect(hero.getByText(`Up next: ${title}`)).toBeVisible();
});

test('the passkey prompt keeps its text readable on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await signUp(page, `e2e-prompt-phone-${Date.now()}@example.test`);
	const heading = page
		.getByRole('region', { name: 'Sign in with a passkey next time' })
		.getByRole('heading');
	await expect(heading).toBeVisible();
	// One or two lines. The buttons wrap below instead of squeezing the text to a word per line.
	expect((await heading.boundingBox())!.height).toBeLessThanOrEqual(48);
});

test('a name without spaces stays inside the page on a phone', async ({ page }) => {
	// People type their address as their name. The greeting shows the first word of it.
	const email = `e2e-longname-${Date.now()}@example.test`;
	const name = 'maximiliane.alexandra.vonhohenzollern@verwaltung.example.ch';
	await signUp(page, email);
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`UPDATE "user" SET name = ${name} WHERE email = ${email}`;
	await sql.end();
	await page.setViewportSize({ width: 375, height: 800 });
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test('a course page fits a 320 px phone, however long the next exercise title', async ({
	page
}) => {
	await login(page, 'learner@example.test');
	await page.setViewportSize({ width: 320, height: 800 });
	// The progress card truncates "Up next: Lock down a namespace with NetworkPolicies" to one line.
	for (const id of ['kubernetes-security', 'cluster-administration']) {
		await page.goto(`/app/courses/${id}`);
		await page.waitForLoadState('networkidle');
		expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBe(320);
	}
});
