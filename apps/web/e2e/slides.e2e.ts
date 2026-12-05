import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { loadContent } from '../src/lib/server/content.ts';
import { login, open } from './helpers.ts';

const course = loadContent('../../content').find((c) => c.id === 'kubernetes-basics')!;

test('a teacher opens course slides, one PDF page per slide', async ({ page }) => {
	await login(page, 'teacher@example.test');
	await open(page, '/app/teach');
	await page.locator('a[href="/app/teach/slides/kubernetes-basics"]').click();
	await expect(page.getByRole('heading', { name: 'Slides: Kubernetes basics' })).toBeVisible();
	const slides = await page.locator('section.slide').count();
	await expect(page.getByText(`${slides} / ${slides}`)).toBeVisible();
	// Theory with diagrams, and one QR card per exercise that links to it.
	expect(await page.locator('[data-kind=concept] figure[role=img] svg').count()).toBeGreaterThan(
		15
	);
	await expect(page.locator('.cards a[href*="/app/learn/"]')).toHaveCount(
		course.exercises.length
	);
	// Every slide fits its 16:9 frame.
	const over = () =>
		page
			.locator('section.slide')
			.evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1).length);
	await expect.poll(over).toBe(0);

	// No hints or solutions.
	const html = await page.content();
	for (const e of course.exercises)
		for (const h of e.hints) expect(html).not.toContain(h.slice(0, 40));

	const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
	expect(violations.map((v) => v.id)).toEqual([]);

	// Present: Next builds the first diagram before it moves on.
	await page.getByRole('button', { name: 'Present' }).click();
	await page.waitForFunction(() => document.fullscreenElement);
	const first = page.locator('[data-kind=concept]').first();
	const hidden = () => first.locator('.d-off').count();
	for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
	const before = await hidden();
	await page.keyboard.press('ArrowRight');
	// One step shows more of the same diagram; it does not jump to the next slide.
	expect(await hidden()).toBeLessThan(before);
	expect(await hidden()).toBeGreaterThan(0);
	await page.keyboard.press('Enter'); // focus is on the deck, not the Present button
	await page.keyboard.press('ArrowRight');
	expect(await hidden()).toBe(0);
	await page.evaluate(() => document.exitFullscreen());

	const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString(
		'latin1'
	);
	expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(slides);
});

test('slides opened from a workshop show its join code', async ({ page }) => {
	const sql = postgres(process.env.DATABASE_URL!);
	const [w] = await sql`SELECT id FROM workshop WHERE code = 'DEMO-2026'`;
	await sql.end();
	await login(page, 'teacher@example.test');
	await open(page, `/app/teach/slides/kubernetes-basics?w=${w.id}`);
	await expect(page.getByText('DEMO-2026').first()).toBeVisible();
	// Another course gets no join card for this workshop.
	await open(page, `/app/teach/slides/linux-basics?w=${w.id}`);
	await expect(page.getByText('DEMO-2026')).toHaveCount(0);
});

test('a learner gets no slides', async ({ page }) => {
	await login(page, 'new@example.test');
	const r = await page.goto('/app/teach/slides/kubernetes-basics');
	expect(r?.status()).toBe(404);
});
