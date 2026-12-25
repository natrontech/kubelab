import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { login, signUp, skipIfNarrow } from './helpers.ts';

/** The Continue card: the one region that says why it picked its exercise. */
const hero = (page: Page) => page.getByRole('region').filter({ hasText: 'Why this one:' });

test('the continue card says what it continues, where and why', async ({ page }) => {
	await login(page, 'learner@example.test');
	const card = hero(page);
	await expect(card.getByText(/^Kubernetes basics · \S/)).toBeVisible();
	await expect(card.getByText(/^Exercise \d+ of \d+ · \d+ min$/)).toBeVisible();
	// Another test may leave a lab running for this shared seed learner.
	await expect(card).toContainText(
		/Why this one: (You started it (today|yesterday|on \w{3} \d+)|Your lab is running with it)\./
	);
	await expect(card.getByRole('img', { name: /^Modules: / })).toBeVisible();
	// The same count as the course card below it.
	const count = (await card.getByText(/^\d+ of \d+ solved$/).textContent())!;
	await expect(page.getByText(count, { exact: true })).toHaveCount(2);
});

test('a peek into a later course does not take over the continue card', async ({ page }) => {
	const email = `e2e-peek-${Date.now()}@example.test`;
	await signUp(page, email);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	// Pro, nothing solved, one exercise of an advanced course started once.
	await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, current_period_end)
		VALUES (${`sub_e2e_${u.id}`}, ${u.id}, ${`cus_e2e_${u.id}`}, 'pro', 'active', now() + interval '20 days')`;
	await sql`INSERT INTO exercise_progress (user_id, exercise_id, checks_total, checks_passed)
		VALUES (${u.id}, 'cluster-administration/control-plane/etcd-backup-restore', 2, 0)`;
	await sql.end();
	await page.reload();
	// The hide button acts only once the page has hydrated.
	await page.waitForLoadState('networkidle');
	// Before the first solve the card asks for a goal; the CKA one names the started exercise.
	await expect(
		page.getByRole('button', { name: 'Prepare for the CKA', exact: true })
	).toHaveAccessibleDescription(/Includes “Back up and restore etcd”, which you started\./);
	await page.getByRole('button', { name: 'Skip for now' }).click();
	const card = hero(page);
	await expect(card.getByText('Kubernetes basics · Introduction', { exact: true })).toBeVisible();
	await expect(card).toContainText(
		'Why this one: Kubernetes basics is where the Kubernetes path starts.'
	);
	const also = page.getByRole('region', { name: /^Also open: Back up and restore etcd$/ });
	await expect(also).toContainText(
		/Cluster administration, opened (today|yesterday|\w{3} \d+)\. Comes after/
	);
	await also.getByRole('button', { name: 'Hide Back up and restore etcd from Home' }).click();
	await expect(also).toBeHidden();
	await page.reload();
	await expect(hero(page)).toBeVisible();
	await expect(also).toBeHidden();
});

test('a new learner sees one next step and no wall of zeros', async ({ page }) => {
	skipIfNarrow();
	await signUp(page, `e2e-progress-${Date.now()}@example.test`);
	await page.getByRole('button', { name: 'Skip for now' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'goal' })).toHaveText(
		'No goal for now. Kubernetes basics comes first.'
	);
	const card = hero(page);
	await expect(card.getByRole('link', { name: /^Start my first lab: / })).toBeVisible();
	await expect(card.getByRole('link', { name: 'Start with Linux basics' })).toHaveAttribute(
		'href',
		'/app/courses/linux-basics'
	);
	// No row of zeros: what the first solve brings, and what a lab is.
	const progress = page.getByRole('region', { name: 'Your progress' });
	await expect(progress.getByText('Your first solve')).toBeVisible();
	await expect(progress.getByText('Earns XP and the First steps badge.')).toBeVisible();
	await expect(progress.getByText(/exercises solved/)).toHaveCount(0);
	for (const label of ['Streak', 'Badges'])
		await expect(progress.getByText(label, { exact: true })).toHaveCount(0);
	// One card is marked to start, the two before it are optional, Pro courses say what opens them.
	await expect(page.getByText('Start here', { exact: true })).toHaveCount(1);
	await expect(page.getByText('Optional', { exact: true })).toHaveCount(2);
	await expect(page.getByText('Opens with Pro')).toHaveCount(3);
	await page.setViewportSize({ width: 375, height: 800 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
});

test('a goal orders the dashboard and can change', async ({ page }) => {
	skipIfNarrow();
	await signUp(page, `e2e-goal-${Date.now()}@example.test`);
	await page.waitForLoadState('networkidle');
	const question = page.getByRole('group', { name: 'What are you working toward?' });
	const cka = question.getByRole('button', { name: 'Prepare for the CKA', exact: true });
	// Free: the courses after Kubernetes basics need Pro, and the answer says so up front.
	await expect(cka).toHaveAccessibleDescription(
		/^Run and repair the cluster itself 3 courses · \d+ exercises · 2 courses need Pro$/
	);
	await cka.click();
	await expect(page.getByRole('status').filter({ hasText: 'Plan set' })).toHaveText(
		/^Plan set for the CKA: 3 courses, \d+ exercises\.$/
	);
	// The pressed card is gone: focus lands on the Continue link that replaced it.
	await expect(hero(page).getByRole('link', { name: /^Start my first lab: / })).toBeFocused();
	await expect(hero(page)).toContainText(
		'Why this one: Kubernetes basics is step 1 of your plan for the CKA.'
	);
	await expect(hero(page)).toContainText(/CKA plan · step 1 of 3/);
	await expect(page.getByRole('heading', { name: 'Your plan for the CKA' })).toBeVisible();
	await expect(
		page.getByRole('heading', { name: 'Cluster administration practice exam' })
	).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Other courses' })).toBeVisible();
	await expect(page.getByText('Steps 2 and 3 open with Pro.')).toBeVisible();
	// The exam's topics, heaviest domain first, none practiced yet.
	const topics = page.getByRole('region', { name: 'CKA topics you practiced' });
	await expect(topics.getByRole('listitem').first()).toContainText(/^\s*Troubleshooting 30%/);
	await expect(topics.getByRole('listitem').first()).toContainText(/0 of \d+ topics practiced$/);
	await expect(
		topics.getByRole('link', { name: 'Troubleshooting: practice a missing topic' })
	).toHaveAttribute('href', /^\/app\/learn\/[\w-]+\/[\w-]+\/[\w-]+$/);
	// Change it: the panel marks the goal, Clear goal goes back to the default.
	await page.getByRole('button', { name: 'Change goal' }).click();
	await expect(
		page.getByRole('button', { name: 'Prepare for the CKA', exact: true })
	).toHaveAttribute('aria-current', 'true');
	await page.getByRole('button', { name: 'Clear goal' }).click();
	await expect(page.getByRole('heading', { name: 'Courses', exact: true })).toBeVisible();
	// The note shows by the courses, and focus returns to the button that opened the panel.
	await expect(page.getByRole('status').last()).toHaveText(/^Goal cleared\./);
	await expect(
		page.getByRole('button', { name: 'Working toward an exam? Set a goal' })
	).toBeFocused();
	await page.reload();
	await expect(page.getByRole('group', { name: 'What are you working toward?' })).toBeHidden();
	await expect(hero(page)).toBeVisible();
});

test('the next badge counts down from the solved exercises', async ({ page }) => {
	await login(page, 'learner@example.test');
	const progress = page.getByRole('region', { name: 'Your progress' });
	const text = await progress.getByText(/^\d+ of \d+ exercises solved$/).textContent();
	const solved = Number(text!.match(/^(\d+) of/)![1]);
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
	const card = hero(page);
	const href = await card.getByRole('link', { name: /^Continue: / }).getAttribute('href');
	const title = await card.getByRole('heading').textContent();
	await page.goto('/app/courses/kubernetes-basics');
	await expect(page.getByRole('link', { name: 'Continue', exact: true })).toHaveAttribute(
		'href',
		href!
	);
	await expect(
		page.getByText(`Up next: ${title!.trim()}`).filter({ visible: true })
	).toBeVisible();
	// On a phone the hero says it too: the progress card comes after every module there.
	await page.setViewportSize({ width: 375, height: 800 });
	const top = page.locator('header').filter({ has: page.getByRole('heading', { level: 1 }) });
	await expect(top.getByText(`Up next: ${title!.trim()}`)).toBeVisible();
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
