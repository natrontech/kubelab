import { expect, test } from '@playwright/test';
import { login, open, skipIfNarrow } from './helpers.ts';

test('/ckad maps the curriculum to exercises and links them', async ({ page }) => {
	await open(page, '/ckad');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Practice for the CKAD on a real cluster'
	);
	await expect(page.getByText(/Exercises for \d+ of \d+ competencies/)).toBeVisible();
	await expect(page.getByRole('link', { name: /Kubernetes basics/ }).first()).toHaveAttribute(
		'href',
		'/courses/kubernetes-basics'
	);
	// A competency opens to the exercises that practice it.
	const rbac = page.locator('details', {
		hasText: 'Authentication, authorization and admission control'
	});
	await rbac.locator('summary').click();
	await expect(rbac.locator('a[href^="/courses/"]').first()).toBeVisible();
	await expect(page.getByText('The Linux Foundation runs the CKAD.')).toBeVisible();
	await expect(
		page.getByRole('contentinfo').getByText(/not affiliated with The\s+Linux Foundation/)
	).toBeVisible();
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
		'content',
		/\/og\/ckad\.png$/
	);
});

test('/cka names what the courses do not cover', async ({ page, request }) => {
	skipIfNarrow();
	await open(page, '/cka');
	await expect(page.getByText('Not in the courses yet').first()).toBeVisible();
	// The row label stays short, so the competency keeps its width on a phone.
	const row = page.locator('p', { hasText: 'Create and manage clusters with kubeadm' }).first();
	await expect(row).toContainText('No exercise yet');
	await expect(page.getByText(/Create and manage clusters with kubeadm/).first()).toBeVisible();
	await expect(
		page.getByText(
			'Kubernetes advanced, Cluster administration and the practice exam need Pro, Exam Pass or Team. The first exercise of each course is free to try.'
		)
	).toBeVisible();
	const xml = await (await request.get('/sitemap.xml')).text();
	for (const exam of ['ckad', 'cka', 'cks']) expect(xml).toContain(`/${exam}</loc>`);
	expect((await request.get('/cksx')).status()).toBe(404);
});

test('/cks has the security course, its practice exam and the k3s paths', async ({ page }) => {
	await open(page, '/cks');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Practice for the CKS on a real cluster'
	);
	await expect(page.getByRole('link', { name: /Kubernetes security/ }).first()).toHaveAttribute(
		'href',
		'/courses/kubernetes-security'
	);
	await expect(
		page.getByRole('heading', { name: 'Kubernetes security practice exam' })
	).toBeVisible();
	// The course card and the exam card sit side by side: their titles line up.
	const top = async (name: string) =>
		(await page.getByRole('heading', { level: 3, name, exact: true }).boundingBox())!.y;
	expect(await top('Kubernetes security')).toBe(await top('Kubernetes security practice exam'));
	await expect(page.getByText(/Upgrade Kubernetes/).first()).toBeVisible();
	await expect(page.getByText(/\/etc\/rancher\/k3s\/config\.yaml/)).toBeVisible();
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
		'content',
		/\/og\/cks\.png$/
	);
});

test('a course on a track links to its exam page', async ({ page }) => {
	await open(page, '/courses/kubernetes-basics');
	await page.getByRole('link', { name: 'Aligned with the CKAD curriculum' }).click();
	await expect(page).toHaveURL(/\/ckad$/);
});

test('the footer links to the exam pages, in both languages', async ({ page }) => {
	const footer = page.getByRole('contentinfo');
	await open(page, '/pricing');
	for (const exam of ['ckad', 'cka', 'cks'])
		await expect(
			footer.getByRole('link', { name: `${exam.toUpperCase()} practice`, exact: true })
		).toHaveAttribute('href', `/${exam}`);
	// The exam pages are English only: the German footer links to the same pages.
	await open(page, '/de/pricing');
	await expect(
		footer.getByRole('link', { name: 'CKA-Vorbereitung', exact: true })
	).toHaveAttribute('href', '/cka');
});

test('a signed-in learner starts an exam page course in the app, not at sign-up', async ({
	page
}) => {
	skipIfNarrow();
	await open(page, '/ckad');
	const start = page.getByRole('main').getByRole('link', { name: 'Start free' });
	await expect(start).toHaveAttribute('href', /^\/signup\?next=%2Fapp%2Fcourses%2F/);
	await login(page, 'learner@example.test');
	await open(page, '/ckad');
	await expect(page.getByRole('main').getByRole('link', { name: 'Open course' })).toHaveAttribute(
		'href',
		/^\/app\/courses\/[\w-]+$/
	);
});

for (const [path, course] of [
	['/cka', 'kubernetes-advanced'],
	['/cks', 'kubernetes-security']
] as const) {
	test(`${path} starts a new account in a free first exercise, not in a locked course`, async ({
		page
	}) => {
		await open(page, path);
		const start = page.getByRole('main').getByRole('link', { name: 'Start free' });
		const next = new URL((await start.getAttribute('href'))!, 'http://x').searchParams.get(
			'next'
		);
		expect(next).toMatch(new RegExp(`^/app/learn/${course}/[\\w-]+/[\\w-]+$`));
		// The first exercise of the course: the one the Free plan opens (plans.ts opens()).
		await open(page, `/courses/${course}`);
		await expect(page.locator(`a[href^="/courses/${course}/"]`).first()).toHaveAttribute(
			'href',
			next!.replace('/app/learn/', '/courses/')
		);
	});
}

test('an exam page sells the Exam Pass: sign-up keeps the plan, a learner goes to checkout', async ({
	page
}) => {
	await open(page, '/cka');
	// Without a price the pass is not on sale yet: the page links to pricing instead.
	const offer = page.locator('section', { hasText: 'Exam date coming up?' });
	test.skip(!(await offer.getByText('paid once:').count()), 'no PRICING in this environment');
	const buy = offer.getByRole('link', { name: 'Buy Exam Pass' });
	await expect(buy).toHaveAttribute('href', '/signup?plan=pass');
	await login(page, 'learner@example.test');
	await open(page, '/cka');
	await expect(buy).toHaveAttribute('href', '/app/checkout?plan=pass');
});

test('/cka draws each domain at its exam weight, filled by its coverage', async ({ page }) => {
	await open(page, '/cka');
	const bars = await page
		.locator('.weights > div:first-child > div')
		.evaluateAll((els) =>
			els.map((e) => [
				Number(getComputedStyle(e).flexGrow),
				(e.firstElementChild as HTMLElement).style.width
			])
		);
	const cards = page.locator('#curriculum .card h3');
	expect(bars).toHaveLength(await cards.count());
	// The weights add up to the whole exam, and kubeadm is missing, so one domain is not full.
	expect(bars.reduce((sum, [grow]) => sum + (grow as number), 0)).toBe(100);
	expect(bars.some(([, width]) => width !== '100%')).toBe(true);
	expect(bars.every(([, width]) => /^\d+(\.\d+)?%$/.test(width as string))).toBe(true);
});

for (const [path, title, course, timed] of [
	['/ckad', 'Kubernetes practice exam', 'Kubernetes basics', true],
	['/cka', 'Cluster administration practice exam', 'Kubernetes advanced', true],
	['/cks', 'Kubernetes security practice exam', 'Kubernetes security', true]
] as const) {
	test(`the ${path} hero shows a mock from its own track`, async ({ page }) => {
		await open(page, path);
		const mock = page.locator('section').first().locator('div[aria-hidden="true"]').first();
		await expect(mock.locator('p.font-semibold').first()).toHaveText(title);
		await expect(mock).toContainText(`${course} · completed`);
		// Only a track with a practice exam shows the clock.
		await expect(mock.getByText('Next task')).toHaveCount(timed ? 1 : 0);
	});
}

test('an exam that does not exist still names the page', async ({ page }) => {
	await login(page, 'learner@example.test');
	expect((await page.goto('/app/exams/nope'))?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: 'This exam does not exist' })).toBeVisible();
	await expect(page).toHaveTitle('Exam not found · KubeLab');
});
