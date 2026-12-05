import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { loadContent } from '../src/lib/server/content.ts';
import { login, open } from './helpers.ts';

const course = loadContent('../../content').find((c) => c.id === 'kubernetes-basics')!;
const slides = 3 + course.modules.length + course.exercises.length;

test('a teacher opens course slides, one PDF page per slide', async ({ page }) => {
	await login(page, 'teacher@example.test');
	await open(page, '/app/teach');
	await page.locator('a[href="/app/teach/slides/kubernetes-basics"]').click();
	await expect(page.getByRole('heading', { name: 'Slides: Kubernetes basics' })).toBeVisible();
	await expect(page.locator('section.slide')).toHaveCount(slides);
	await expect(page.getByText(`${slides} / ${slides}`)).toBeVisible();
	// Every slide fits its 16:9 frame.
	const over = () =>
		page
			.locator('section.slide')
			.evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1).length);
	await expect.poll(over).toBe(0);

	// Task text only: no check names, hints or solutions.
	const html = await page.content();
	for (const e of course.exercises)
		for (const h of e.hints) expect(html).not.toContain(h.slice(0, 40));

	const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
	expect(violations.map((v) => v.id)).toEqual([]);

	const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString(
		'latin1'
	);
	expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(slides);
});

test('a learner gets no slides', async ({ page }) => {
	await login(page, 'new@example.test');
	const r = await page.goto('/app/teach/slides/kubernetes-basics');
	expect(r?.status()).toBe(404);
});
