import { expect, test } from '@playwright/test';

// The widget only renders in demo mode (FEEDBACK_DIR set). Nothing is sent, so no note files.
test('feedback picker selects an element without the page reacting', async ({ page }) => {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	const toggle = page.getByRole('button', { name: 'Feedback', exact: true });
	test.skip(!(await toggle.isVisible()), 'feedback widget is off');

	await toggle.click();
	await page.getByRole('button', { name: 'Pick element' }).click();
	await expect(page.getByRole('dialog')).toBeHidden();

	// Esc cancels and brings the dialog back.
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toBeVisible();
	await expect(page.getByTestId('feedback-target')).toHaveCount(0);

	const link = page.locator('main a[href="/signup"]').first();
	await link.scrollIntoViewIfNeeded();
	const b = (await link.boundingBox())!;
	await page.getByRole('button', { name: 'Pick element' }).click();
	// The overlay covers the page, so drive the mouse by coordinates.
	await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
	await page.mouse.down();
	await page.mouse.up();

	await expect(page).toHaveURL('/');
	await expect(page.getByTestId('feedback-target')).toContainText(
		(await link.innerText()).trim()
	);
	const selector = await page.getByTestId('feedback-target').getAttribute('title');
	expect(
		await page.locator(selector!).evaluate((e) => e.closest('a')?.getAttribute('href'))
	).toBe('/signup');
});
