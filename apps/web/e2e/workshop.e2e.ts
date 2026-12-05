import { expect, test } from '@playwright/test';
import { loadContent } from '../src/lib/server/content.ts';
import { login, open } from './helpers.ts';

// scripts/seed.ts: Grace (learner@) is in the teacher's running workshop on Kubernetes basics.
const exercise = loadContent('../../content').find((c) => c.id === 'kubernetes-basics')!
	.exercises[0];

test('a participant asks the trainer a question, the trainer sees and resolves it', async ({
	browser
}) => {
	const question = `What does the kubelet do? ${Date.now()}`;
	const learner = await browser.newPage();
	await login(learner, 'learner@example.test');
	await open(learner, `/app/learn/${exercise.id}`);
	await learner.getByRole('button', { name: /Ask trainer|Trainer notified/ }).click();
	const dlg = learner.getByRole('dialog', { name: 'Ask your trainer' });
	await dlg.getByLabel('I have a question').check();
	await dlg.getByLabel('Message').fill(question);
	await dlg.getByRole('button', { name: 'Send' }).click();
	await expect(dlg).toBeHidden();
	await expect(learner.getByRole('button', { name: 'Trainer notified' })).toBeVisible();

	const teacher = await browser.newPage();
	await login(teacher, 'teacher@example.test');
	await open(teacher, '/app/teach');
	await teacher.getByRole('link', { name: /Kubernetes basics, half day/ }).click();
	const item = teacher.getByRole('listitem').filter({ hasText: question });
	await expect(item.getByText('Question', { exact: true })).toBeVisible();
	await item.getByRole('button', { name: 'Mark resolved' }).click();
	await expect(teacher.getByText(question)).toBeHidden();

	// Grace has finished exercises of the course, so the leaderboard ranks her.
	const board = teacher.getByRole('region', { name: 'Leaderboard' });
	await expect(board.getByText('Grace Hopper')).toBeVisible();
	await board.getByRole('button', { name: 'Show' }).click();
	const screen = teacher.getByRole('dialog', { name: /Leaderboard/ });
	await expect(screen.getByText('Grace H.').first()).toBeVisible();
	await expect(screen.getByText('Top score')).toBeVisible();
});

test('a workshop has at most as many seats as the team pays for', async ({ page }) => {
	// scripts/seed.ts: the teacher's team has 12 seats.
	await login(page, 'teacher@example.test');
	await open(page, '/app/teach');
	await expect(page.getByText('Up to 12, the seats of your team.')).toBeVisible();
	await page.getByLabel('Title').fill(`Too big ${Date.now()}`);
	await page.getByLabel('Seats').fill('13');
	await page.getByRole('button', { name: 'Create workshop' }).click();
	await expect(
		page.getByText('Your team has 12 seats, so a workshop has up to 12.')
	).toBeVisible();
	await expect(page).toHaveURL(/\/app\/teach$/);
});
