import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login, open, signUp } from './helpers.ts';

const sql = postgres(
	process.env.DATABASE_URL ?? 'postgres://kubelab:kubelab@127.0.0.1:55433/kubelab',
	{ onnotice: () => {}, max: 1 }
);

test('the dot shows until the learner opens What is new, then stays gone on another device', async ({
	page,
	browser
}) => {
	const email = `e2e-whatsnew-${Date.now()}@example.test`;
	await signUp(page, email);
	// Highlights from before the sign-up count as seen: back-date the account so every one is new.
	await sql`UPDATE "user" SET created_at = '2026-01-01' WHERE email = ${email}`;
	await open(page, '/app/exams');
	const button = page.getByRole('button', { name: /^What's new, \d+ new$/ });
	await expect(button).toBeVisible();
	await expect(page.getByTestId('whats-new-dot')).toBeVisible();

	// Keyboard only: the button opens the panel and focus moves to the first highlight.
	await button.focus();
	await page.keyboard.press('Enter');
	const panel = page.getByRole('dialog', { name: "What's new" });
	await expect(panel).toBeVisible();
	const links = panel.getByRole('link');
	await expect(links.first()).toBeFocused();
	await expect(links.first()).toHaveAccessibleName(/^New (Course|Exam|Feature): /);
	await page.keyboard.press('Tab');
	await expect(links.nth(1)).toBeFocused();
	await expect(panel.getByRole('link', { name: 'Read the full changelog' })).toBeVisible();
	// Axe would measure the highlights halfway through their fade-in.
	await panel.evaluate((el) =>
		Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished))
	);
	const { violations } = await new AxeBuilder({ page })
		.include('#whats-new')
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
		.analyze();
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual(
		[]
	);

	// Escape closes it and gives focus back; opening it marked everything seen.
	await page.keyboard.press('Escape');
	await expect(panel).toBeHidden();
	await expect(page.getByRole('button', { name: "What's new" })).toBeFocused();
	await expect(page.getByTestId('whats-new-dot')).toHaveCount(0);

	const other = await browser.newPage();
	await login(other, email, '/app/exams');
	await expect(other.getByRole('button', { name: "What's new", exact: true })).toBeVisible();
	await expect(other.getByTestId('whats-new-dot')).toHaveCount(0);
	await other.close();
});

test('a highlight in the panel opens its page and the panel fits a phone', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 760 });
	await login(page, 'learner@example.test', '/app/exams');
	await page.getByRole('button', { name: /^What's new/ }).click();
	const panel = page.getByRole('dialog', { name: "What's new" });
	await expect(panel).toBeVisible();
	const box = (await panel.boundingBox())!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(375);
	await panel.getByRole('link', { name: /A practice exam for the CKA$/ }).click();
	await expect(page).toHaveURL(/\/app\/exams\/cluster-administration$/);
	await expect(panel).toBeHidden();
});

test('the changelog shows the highlights above the release notes', async ({ page }) => {
	await open(page, '/changelog');
	const highlights = page.getByRole('region', { name: 'Highlights' });
	await expect(
		highlights.getByRole('link', { name: 'Course: Cluster administration' })
	).toBeVisible();
	await expect(highlights.getByText('Pro plan', { exact: true }).first()).toBeVisible();
	// The notes follow the highlights, not the other way round.
	const top = async (l: ReturnType<typeof page.locator>) => (await l.boundingBox())!.y;
	const firstRelease = page.getByRole('heading', { level: 2, name: /^\d+\.\d+\.\d+/ }).first();
	expect(await top(highlights)).toBeLessThan(await top(firstRelease));
});

test('the dashboard card shows the newest highlight and stays dismissed', async ({ page }) => {
	const email = `e2e-whatsnew-card-${Date.now()}@example.test`;
	await signUp(page, email);
	await sql`UPDATE "user" SET created_at = '2026-01-01' WHERE email = ${email}`;
	await open(page, '/app');
	const card = page.getByRole('region', { name: /^New (course|exam|feature): / });
	await expect(card).toBeVisible();
	await expect(card.getByRole('button', { name: /^See all \d+$/ })).toBeVisible();
	// Only one card, however many highlights are new.
	await expect(page.getByRole('region', { name: /^New (course|exam|feature): / })).toHaveCount(1);
	await page.setViewportSize({ width: 375, height: 800 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

	await card.getByRole('button', { name: /^Dismiss / }).click();
	await expect(card).toBeHidden();
	// One seen state: the header dot goes with the card.
	await expect(page.getByTestId('whats-new-dot')).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(card).toHaveCount(0);
});
