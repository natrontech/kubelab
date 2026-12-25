import { expect, test } from '@playwright/test';
import { open, skipIfNarrow, weekForSale } from './helpers.ts';

const phone = { viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true };

test.describe('before the page script runs', () => {
	test.use({ ...phone, javaScriptEnabled: false });

	test('the mobile menu opens with a tap', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('button', { name: 'Menu' }).tap();
		await expect(
			page.getByRole('navigation', { name: 'Mobile' }).getByRole('link', { name: 'Pricing' })
		).toBeVisible();
	});

	test('a paid plan card leads to sign-up with its plan', async ({ page }) => {
		await page.goto('/pricing');
		const off = page.getByRole('button', { name: 'Get Pro', disabled: true });
		test.skip(!!(await off.count()), 'no PRICING in this environment');
		await page.getByRole('link', { name: 'Get Pro' }).tap();
		await page.waitForURL(/\/signup\?plan=pro-(month|year)$/);
		await page.goto('/pricing');
		await page.getByRole('link', { name: 'Buy Exam Pass' }).tap();
		await page.waitForURL(/\/signup\?plan=pass$/);
	});
});

test.describe('the mobile menu', () => {
	test.use(phone);

	test('closes on Escape and after a link', async ({ page }) => {
		await open(page, '/');
		const menu = page.getByRole('navigation', { name: 'Mobile' });
		const toggle = page.getByRole('button', { name: 'Menu' });
		await toggle.tap();
		await expect(menu).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await toggle.tap();
		await menu.getByRole('link', { name: 'Pricing' }).tap();
		await page.waitForURL('**/pricing');
		await expect(menu).toBeHidden();
	});
});

test.describe('public pages on a phone', () => {
	test.use(phone);

	test('the footer link groups sit two a row', async ({ page }) => {
		await page.goto('/pricing');
		const footer = page.getByRole('contentinfo');
		const [product, company] = await Promise.all(
			['Product', 'Company'].map(
				async (t) => (await footer.getByText(t, { exact: true }).boundingBox())!
			)
		);
		expect(company.y).toBe(product.y);
		expect(company.x).toBeGreaterThan(product.x);
	});

	// Sections crop on purpose, so a page can cut text without any horizontal scroll.
	test('no text runs past the right edge', async ({ page }) => {
		for (const path of [
			'/',
			'/courses',
			'/courses/cluster-administration',
			'/pricing',
			'/workshops',
			'/cka',
			'/ckad',
			'/de'
		]) {
			expect((await page.goto(path))?.status(), path).toBe(200);
			await page.waitForLoadState('networkidle');
			const cut = await page.evaluate(() =>
				[...document.querySelectorAll('main :is(h1, h2, h3, p, li, a, button)')]
					// Decoration and the marquee run past the edge by design.
					.filter((e) => !e.closest('[aria-hidden="true"], [inert], .marquee'))
					// innerWidth grows to fit content that runs over on a phone, so it can't catch it.
					.filter(
						(e) =>
							e.getBoundingClientRect().right >
							document.documentElement.clientWidth + 1
					)
					.map((e) => `${e.tagName} ${e.textContent!.trim().slice(0, 40)}`)
			);
			expect(cut, path).toEqual([]);
		}
	});

	test('the pricing promises line up under each other', async ({ page }) => {
		await page.goto('/pricing');
		const main = page.getByRole('main');
		const lefts = await Promise.all(
			['Cancel any time', 'Secure checkout with Stripe', 'An invoice for every payment'].map(
				async (t) => (await main.locator('li', { hasText: t }).boundingBox())!.x
			)
		);
		expect(new Set(lefts).size, `${lefts}`).toBe(1);
	});

	test('the plan table names both courses a plan unlocks, as the plan cards do', async ({
		page
	}) => {
		await page.goto('/pricing');
		await expect(
			page.getByRole('table').getByText('Kubernetes advanced and security', { exact: true })
		).toBeVisible();
	});

	test('an exercise page offers the lab before the next exercise', async ({ page }) => {
		await page.goto('/courses/kubernetes-basics/first-steps/run-pod');
		const main = page.getByRole('main');
		const cta = await main.getByRole('link', { name: 'Start free' }).boundingBox();
		const next = await main.getByRole('navigation', { name: 'Exercises' }).boundingBox();
		expect(cta!.y).toBeLessThan(next!.y);
	});

	test('a course page offers the start button before its exercise list', async ({ page }) => {
		await page.goto('/courses/kubernetes-basics');
		const main = page.getByRole('main');
		const start = main.getByRole('link', { name: 'Start free' });
		const list = main.getByRole('list').first();
		expect((await start.boundingBox())!.y).toBeLessThan((await list.boundingBox())!.y);
		// On a desktop the card stays beside the list.
		await page.setViewportSize({ width: 1280, height: 800 });
		const [card, rows] = [(await start.boundingBox())!, (await list.boundingBox())!];
		expect(card.x).toBeGreaterThan(rows.x + rows.width);
		expect(card.y).toBeLessThan(rows.y + rows.height);
	});

	test('an exercise page sets its section headings in one size', async ({ page }) => {
		await page.goto('/courses/kubernetes-basics/first-steps/run-pod');
		const sizes = await page
			.getByRole('main')
			.getByRole('heading', { level: 2 })
			.evaluateAll((hs) => hs.map((h) => getComputedStyle(h).fontSize));
		expect(sizes.length).toBeGreaterThan(1);
		expect(new Set(sizes).size, sizes.join()).toBe(1);
	});
});

test('the exercise marquee keeps drifting after a click and shows whole chips', async ({
	page
}) => {
	await open(page, '/');
	const chip = page.locator('.marquee a').first();
	// A click focuses the link before it navigates: the row must not stop or jump back.
	await chip.evaluate((a: HTMLElement) => a.focus());
	expect(await chip.evaluate((a) => getComputedStyle(a.closest('.row')!).animationName)).not.toBe(
		'none'
	);
	// The chip's 1px ring sits inside the row's clip, top and bottom.
	const [clip, box] = await chip.evaluate((a) =>
		[a.closest('.clip')!, a].map((e) => e.getBoundingClientRect().toJSON())
	);
	expect(clip.top).toBeLessThanOrEqual(box.top - 1);
	expect(clip.bottom).toBeGreaterThanOrEqual(box.bottom + 1);
	// Decoration for keyboards and screen readers: See all exercises carries the same links.
	await expect(page.locator('.marquee')).toHaveAttribute('aria-hidden', 'true');
	expect(await page.locator('.marquee a:not([tabindex="-1"])').count()).toBe(0);
	// Without motion the rows scroll by hand.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const still = page.locator('.marquee .clip').first();
	expect(await still.evaluate((c) => getComputedStyle(c).overflowX)).toBe('auto');
});

// WCAG 2.2.2: these pages loop longer than five seconds, so one button pauses every loop.
for (const path of ['/', '/workshops', '/ckad', '/courses'])
	test(`${path} has a button that pauses every animation`, async ({ page }) => {
		await open(page, path);
		const states = () =>
			page.evaluate(() => [
				...new Set(
					[...document.querySelectorAll('main *')]
						.map((e) => getComputedStyle(e))
						.filter((s) => s.animationIterationCount === 'infinite')
						.map((s) => s.animationPlayState)
				)
			]);
		expect(await states()).toEqual(['running']);
		await page.getByRole('button', { name: 'Pause animations' }).click();
		expect(await states()).toEqual(['paused']);
		await page.getByRole('button', { name: 'Play animations' }).click();
		expect(await states()).toEqual(['running']);
		// Under reduced motion nothing moves, and the button would do nothing.
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await expect(page.getByRole('button', { name: 'Pause animations' })).toBeHidden();
	});

test('a paid course page says that its first exercise is free to try', async ({ page }) => {
	skipIfNarrow();
	await open(page, '/courses/kubernetes-security');
	await expect(page.getByText('The first exercise is free to try.')).toBeVisible();
	await open(page, '/de/courses/kubernetes-security');
	await expect(page.getByText('Die erste Übung kannst du kostenlos ausprobieren.')).toBeVisible();
});

for (const [path, compute] of [
	['/', 'The labs can also run on your own compute'],
	['/de', 'Die Labs laufen auf Wunsch auch auf deiner eigenen Infrastruktur']
]) {
	test(`${path} offers your own compute and names no provider or lab location`, async ({
		page
	}) => {
		await open(page, path);
		await expect(page.getByText(compute)).toBeVisible();
		// Provider and location belong in the subprocessor list, not on the landing or in its
		// FAQ data (decision: drop "labs in Germany").
		expect(await page.content()).not.toMatch(/hetzner|germany|deutschland/i);
	});
}

test('the landing names all practice exams, with one German word for them', async ({ page }) => {
	await open(page, '/');
	await expect(
		page.getByText('Timed practice exams for the CKAD, CKA and CKS', { exact: true })
	).toBeVisible();
	expect(await page.content()).not.toContain('10 tasks in 60 minutes');
	await open(page, '/de');
	await expect(
		page.getByText('Übungsprüfungen mit Zeitlimit für CKAD, CKA und CKS', { exact: true })
	).toBeVisible();
	expect(await page.content()).not.toContain('Probeprüfung');
});

test('the changelog names no hosting provider', async ({ page }) => {
	await open(page, '/changelog');
	await expect(page.getByRole('heading', { name: 'Changelog' })).toBeVisible();
	expect(await page.content()).not.toMatch(/hetzner/i);
});

for (const [path, heading] of [
	['/', 'Tools you practice with'],
	['/de', 'Werkzeuge, mit denen du übst']
]) {
	test(`${path} shows the logos of the tools the labs use`, async ({ page }) => {
		await open(page, path);
		const list = page.getByRole('region', { name: heading }).getByRole('listitem');
		await expect(list).toHaveText([
			'Kubernetes',
			'Helm',
			'k3s',
			'containerd',
			'CoreDNS',
			'Falco',
			'Podman'
		]);
		for (const img of await list.locator('img').all()) {
			await img.scrollIntoViewIfNeeded();
			expect(await img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
		}
	});
}

test('the audience tabs move with the arrow keys', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('tab', { name: 'Learners' }).focus();
	await page.keyboard.press('ArrowLeft');
	const trainers = page.getByRole('tab', { name: 'Trainers' });
	await expect(trainers).toBeFocused();
	await expect(trainers).toHaveAttribute('aria-selected', 'true');
});

test('a public course page names a level only where it differs from the course', async ({
	page
}) => {
	await open(page, '/courses/kubernetes-basics');
	const rows = page.getByRole('main').getByRole('listitem');
	await expect(rows.filter({ hasText: /intermediate/i }).first()).toBeVisible();
	await expect(rows.filter({ hasText: /beginner/i })).toHaveCount(0);
});

test('the footer newsletter field is wide enough on a tablet', async ({ page }) => {
	for (const width of [768, 900, 1024]) {
		await page.setViewportSize({ width, height: 900 });
		await open(page, '/pricing');
		const box = await page
			.getByRole('contentinfo')
			.getByLabel('Email for the newsletter')
			.boundingBox();
		expect(box!.width, `${width} px`).toBeGreaterThan(180);
	}
});

// A long command, a long word in a title, the German header and a German table.
for (const path of [
	'/courses/kubernetes-basics/helm/update-helm-release',
	'/courses/kubernetes-basics/storage/create-pvc-for-deployment',
	'/courses/cluster-administration',
	'/de',
	'/de/legal/subprocessors'
]) {
	test(`${path} fits a 320 px phone`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 700 });
		await open(page, path);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
	});
}

test('a short name in the task text stays on one line', async ({ page }) => {
	for (const width of [390, 1280]) {
		await page.setViewportSize({ width, height: 800 });
		await open(page, '/courses/kubernetes-basics/helm/update-helm-release');
		const split = await page
			.locator('.prose-kubelab :not(pre) > code')
			.evaluateAll((els) =>
				els
					.filter(
						(e) => (e.textContent ?? '').length <= 20 && e.getClientRects().length > 1
					)
					.map((e) => e.textContent)
			);
		expect(split, `${width} px`).toEqual([]);
	}
});

test('the team mock speaks the page language, its app screen stays English', async ({ page }) => {
	for (const [path, note] of [
		['/', 'One invoice for the team'],
		['/de', 'Eine Rechnung fürs ganze Team']
	]) {
		await open(page, path);
		await page.getByRole('tab', { name: 'Teams' }).click();
		await expect(page.getByText(note, { exact: true })).toBeVisible();
		await expect(page.getByText('Invite pending', { exact: true })).toBeVisible();
	}
});

test('an exercise title breaks a long kind between its words, not inside one', async ({ page }) => {
	for (const width of [320, 390]) {
		await page.setViewportSize({ width, height: 800 });
		await open(page, '/courses/kubernetes-basics/storage/create-pvc-for-deployment');
		// Where each line of the title starts: a line may start after a space or at a
		// capital that follows a lowercase letter (PersistentVolume|Claim).
		const bad = await page.locator('h1').evaluate((h1) => {
			const chars: { c: string; top: number }[] = [];
			const walk = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
			for (let n; (n = walk.nextNode());)
				for (let i = 0; i < n.textContent!.length; i++) {
					const r = document.createRange();
					r.setStart(n, i);
					r.setEnd(n, i + 1);
					chars.push({
						c: n.textContent![i],
						top: Math.round(r.getBoundingClientRect().top)
					});
				}
			return chars
				.map((x, i) => [chars[i - 1], x] as const)
				.filter(
					([a, b]) =>
						a &&
						b.top > a.top + 5 &&
						a.c !== ' ' &&
						!(/[a-z]/.test(a.c) && /[A-Z]/.test(b.c))
				)
				.map(([a, b]) => a.c + '|' + b.c);
		});
		expect(bad, `at ${width} px`).toEqual([]);
	}
});

test('the landing course cards end on one line per row, track badge or not', async ({ page }) => {
	// A badge under the meta line pushed it up in some cards. Six cards in one row were 168 px
	// wide and broke "administration" in two: three a row at most.
	await page.setViewportSize({ width: 1440, height: 900 });
	await open(page, '/');
	const path = page
		.locator('ol')
		.filter({ has: page.locator('a[href="/courses/linux-basics"]') });
	const metas = path.locator('p', { hasText: /^\d+ exercises/ });
	await expect(metas).toHaveCount(6);
	const tops = await metas.evaluateAll((es) =>
		es.map((e) => Math.round(e.getBoundingClientRect().top))
	);
	expect(new Set(tops).size, tops.join(', ')).toBe(2);
	for (const w of await path.locator('li').evaluateAll((es) => es.map((e) => e.clientWidth)))
		expect(w).toBeGreaterThan(280);
	await expect(path.getByText('CKAD', { exact: true })).toBeVisible();
});

for (const path of ['/', '/pricing', '/de', '/de/pricing'])
	test(`${path} keeps each plan's price inside its card on a tablet`, async ({ page }) => {
		// Three cards in a row at 768 px: a long price once ran past the Pro card.
		// With the Week Pass for sale, four cards in two rows.
		await page.setViewportSize({ width: 768, height: 1000 });
		await open(page, path);
		const cards = page.locator('div.rounded-xl:has(> div > h3)');
		await expect(cards).toHaveCount(weekForSale ? 4 : 3);
		const out = await cards.evaluateAll((cs) =>
			cs.flatMap((c) => {
				const r = c.getBoundingClientRect();
				return [...c.querySelectorAll('span, p, a, button')]
					.filter((e) => e.getBoundingClientRect().right > r.right - 1)
					.map((e) => e.textContent!.trim());
			})
		);
		expect(out).toEqual([]);
	});

test('the landing plan buttons line up', async ({ page }) => {
	await page.setViewportSize({ width: 1024, height: 900 });
	await open(page, '/');
	const cards = page.locator('div.rounded-xl:has(> div > h3)');
	// The buttons of the cards in one row (four cards wrap into two rows).
	const rows = await cards.evaluateAll((cs) => {
		const by = new Map<number, number[]>();
		for (const c of cs) {
			const top = Math.round(c.getBoundingClientRect().top);
			const b = Math.round(c.querySelector('a, button')!.getBoundingClientRect().bottom);
			by.set(top, [...(by.get(top) ?? []), b]);
		}
		return [...by.values()];
	});
	for (const bottoms of rows)
		expect(Math.max(...bottoms) - Math.min(...bottoms), bottoms.join(', ')).toBeLessThanOrEqual(
			2
		);
});

test('the course list marks the courses that need a paid plan', async ({ page }) => {
	skipIfNarrow();
	await page.goto('/courses');
	const card = (title: string) =>
		page.getByRole('main').getByRole('link').filter({ hasText: title });
	await expect(card('Kubernetes security')).toContainText('Pro');
	await expect(card('Kubernetes advanced')).toContainText('Pro');
	await expect(card('Linux basics')).not.toContainText('Pro');
	await expect(card('Kubernetes basics')).not.toContainText('Pro');
});

test('the closing call to action pairs a filled and an outlined button, like the hero', async ({
	page
}) => {
	await open(page, '/');
	const style = (i: number) =>
		page
			.getByRole('link', { name: 'Book a team workshop' })
			.nth(i)
			.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]);
	const [hero, final] = [await style(0), await style(-1)];
	// A grey pill next to the white one read as a second primary button.
	expect(final).toEqual(hero);
	expect(final[0]).toBe('rgba(0, 0, 0, 0)');
});
