import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { login } from './helpers.ts';

const EX = 'kubernetes-basics/first-steps/run-pod';
const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

/** A lab of a new account that exists only in the database: the test moves its state. */
async function fakeLab() {
	const id = `e2e-lab-${randomUUID().slice(0, 8)}`;
	const email = `${id}@example.test`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'Lab Tester', ${email}, true, now(), now())`;
	await sql`INSERT INTO exercise_progress (user_id, exercise_id) VALUES (${id}, ${EX})`;
	await sql`INSERT INTO environment (user_id, state, ready_at, expires_at, idle_minutes)
		VALUES (${id}, 'ready', now() - interval '23 minutes', now() + interval '37 minutes', 30)`;
	return {
		email,
		set: (state: string) => sql`UPDATE environment SET state = ${state},
			ready_at = ${state === 'requested' || state === 'provisioning' ? null : sql`ready_at`},
			stopped_at = ${state === 'stopped' ? sql`now()` : null} WHERE user_id = ${id}`,
		drop: () => sql`DELETE FROM "user" WHERE id = ${id}`
	};
}

const card = (page: Page, title: RegExp) => page.getByRole('region', { name: title });

test('the dashboard follows a lab from the boot to the saved stop', async ({ page }) => {
	const lab = await fakeLab();
	try {
		await lab.set('provisioning');
		await login(page, lab.email);
		const booting = card(page, /^Booting your lab \d+ s/);
		await expect(booting).toContainText('Lab time does not count yet.');
		await expect(booting.getByRole('button', { name: 'Cancel' })).toBeVisible();

		await sql`UPDATE environment SET state = 'ready', ready_at = now() - interval '23 minutes'
			WHERE user_id = (SELECT id FROM "user" WHERE email = ${lab.email})`;
		const running = card(page, /^Your lab is running/);
		await expect(running).toContainText('It has used 23 min of your lab time');
		await expect(running).toContainText('Without activity it stops in 30 min.');
		await expect(running.getByRole('link', { name: 'Open lab' })).toHaveAttribute(
			'href',
			`/app/learn/${EX}`
		);

		await running.getByRole('button', { name: 'Stop and save' }).click();
		const saving = card(page, /^Saving your lab \d+ s/);
		await expect(saving).toContainText('Lab time stopped counting.');
		await expect(saving.getByRole('heading')).toBeFocused();
		await expect(saving.getByRole('button')).toHaveCount(0);
		await expect(page.getByRole('status').filter({ hasText: 'Lab: Saving' })).toBeAttached();

		await lab.set('stopped');
		await expect(card(page, /^Lab stopped/)).toContainText('Your work is saved.');
		await page.reload();
		await expect(page.getByRole('heading', { name: /^Welcome back/ })).toBeVisible();
		await expect(card(page, /^Lab stopped/)).toHaveCount(0);
	} finally {
		await lab.drop();
	}
});

test('a Stop without an answer says so, and works on the next click', async ({ page }) => {
	const lab = await fakeLab();
	try {
		await login(page, lab.email);
		const stop = card(page, /^Your lab is running/).getByRole('button', {
			name: 'Stop and save'
		});
		await page.route('**/api/env', (r) =>
			r.request().method() === 'DELETE' ? r.abort() : r.fallback()
		);
		await stop.click();
		const alert = page
			.getByRole('alert')
			.filter({ hasText: 'KubeLab did not answer. Try again.' });
		await expect(alert).toBeVisible();
		// The polls that follow find the lab still running: the failed Stop stays on screen.
		const poll = page.waitForResponse('**/api/env');
		await page.evaluate(() => dispatchEvent(new Event('online')));
		await poll;
		await expect(alert).toBeVisible();
		await page.unroute('**/api/env');
		await stop.click();
		await expect(card(page, /^Saving your lab/)).toBeVisible();
		await expect(alert).toHaveCount(0);
	} finally {
		await lab.drop();
	}
});

test('a canceled boot claims no saved work and no lab time', async ({ page }) => {
	const lab = await fakeLab();
	try {
		await lab.set('provisioning');
		await login(page, lab.email);
		await card(page, /^Booting your lab/)
			.getByRole('button', { name: 'Cancel' })
			.click();
		await expect(card(page, /^Stopping your lab/)).toContainText('It used no lab time.');
		await lab.set('stopped');
		const canceled = card(page, /^Lab start canceled/);
		await expect(canceled).toContainText('It used no lab time.');
		await expect(canceled).not.toContainText('saved');
	} finally {
		await lab.drop();
	}
});

test('every app page shows a running lab in the header, with Stop', async ({ page }) => {
	const lab = await fakeLab();
	try {
		await login(page, lab.email, '/app/exams');
		const control = page.getByRole('banner').getByRole('button', { name: /^Lab: Running/ });
		await expect(control).toContainText('37 min left');
		await control.click();
		const panel = page.getByRole('dialog', { name: 'Lab running' });
		await expect(panel.getByRole('link', { name: 'Open lab' })).toHaveAttribute(
			'href',
			`/app/learn/${EX}`
		);
		await page.keyboard.press('Escape');

		// The dashboard shows it in full instead.
		await page.getByRole('link', { name: 'Home', exact: true }).click();
		await expect(card(page, /^Your lab is running/)).toBeVisible();
		await expect(control).toHaveCount(0);

		await page.getByRole('link', { name: 'Exams', exact: true }).click();
		await page.getByRole('banner').getByRole('button', { name: 'Stop', exact: true }).click();
		const saving = page.getByRole('banner').getByRole('button', { name: /^Lab: Saving/ });
		await expect(saving).toBeVisible();
		await expect(saving).toBeFocused();
		await lab.set('stopped');
		const stopped = page.getByRole('banner').getByRole('button', { name: /^Lab: Stopped/ });
		await expect(stopped).toBeVisible();
		await expect(stopped).toBeHidden({ timeout: 15_000 });
	} finally {
		await lab.drop();
	}
});

test('without a lab the header shows no lab control', async ({ page }) => {
	const lab = await fakeLab();
	try {
		await lab.set('stopped');
		await login(page, lab.email, '/app/exams');
		await expect(page.getByRole('heading', { name: 'Practice exams' })).toBeVisible();
		await expect(page.getByRole('button', { name: /^Lab: / })).toHaveCount(0);
	} finally {
		await lab.drop();
	}
});
