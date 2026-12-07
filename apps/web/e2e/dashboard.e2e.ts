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
