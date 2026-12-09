import { beforeEach, expect, test, vi } from 'vitest';

const { calls, send, track, customerOf, update } = vi.hoisted(() => ({
	calls: [] as string[],
	send: vi.fn(async (_: { to: string; text: string; replyTo?: string }) => {}),
	track: vi.fn(async () => {}),
	customerOf: vi.fn(async (): Promise<string | null> => 'cus_1'),
	update: vi.fn(async () => ({}))
}));
vi.mock('$app/env/private', () => ({ SUPPORT_ADDRESS: 'support@example.com' }));
vi.mock('#lib/server/db/index.ts', () => ({
	db: { delete: () => ({ where: async () => void calls.push('sessions') }) }
}));
vi.mock('#lib/server/email.ts', () => ({ layout: () => '', mailError: () => 'x', send }));
vi.mock('#lib/server/events.ts', () => ({ track }));
vi.mock('#lib/server/billing.ts', () => ({
	customerOf,
	stripe: () => ({ customers: { update } })
}));
const { emailChanged, masked } = await import('./email-change.ts');

const u = { id: 'u1', email: 'new@example.org', locale: null };
beforeEach(() => {
	calls.length = 0;
	vi.clearAllMocks();
});

test('hides all but the first letter of the new address', () => {
	expect(masked('jan.doe@example.org')).toBe('j***@example.org');
	expect(masked('a@b.ch')).toBe('a***@b.ch');
});

test('ends other sessions, tells the old address and moves the Stripe customer', async () => {
	await emailChanged(u, 'old@example.com', 's1');
	expect(calls).toEqual(['sessions']);
	const mail = send.mock.calls[0][0];
	expect(mail.to).toBe('old@example.com');
	expect(mail.replyTo).toBe('support@example.com');
	expect(mail.text).toContain('n***@example.org');
	expect(mail.text).not.toContain('new@example.org');
	expect(mail.text).toContain('u1');
	expect(update).toHaveBeenCalledWith('cus_1', { email: 'new@example.org' });
	expect(track).toHaveBeenCalledWith('email_changed', 'u1');
});

test('a learner who never paid has no Stripe customer to move', async () => {
	customerOf.mockResolvedValueOnce(null);
	await emailChanged(u, 'old@example.com', 's1');
	expect(update).not.toHaveBeenCalled();
});

test('a failing mail or Stripe never undoes a change that happened', async () => {
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	send.mockRejectedValueOnce(new Error('smtp down'));
	update.mockRejectedValueOnce(
		Object.assign(new Error('no such customer'), { code: 'resource_missing' })
	);
	await expect(emailChanged(u, 'old@example.com', 's1')).resolves.toBeUndefined();
	expect(track).toHaveBeenCalled();
	expect(log).toHaveBeenCalledTimes(2);
	log.mockRestore();
});
