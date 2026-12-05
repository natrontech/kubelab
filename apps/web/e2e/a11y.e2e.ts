import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { login, open } from './helpers.ts';

/** WCAG 2.2 A and AA rules that axe can decide on its own. */
async function audit(page: Page, path: string) {
	await open(page, path);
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
	'/changelog',
	'/login',
	'/signup',
	'/legal/privacy'
]) {
	test(`${path} has no axe violations`, ({ page }) => audit(page, path));
}

test('the learner app has no axe violations', async ({ page }) => {
	await login(page, 'learner@example.test');
	for (const path of [
		'/app',
		'/app/courses',
		'/app/exams',
		'/app/settings/account',
		'/app/settings/billing',
		'/app/settings/profile'
	])
		await audit(page, path);
});
