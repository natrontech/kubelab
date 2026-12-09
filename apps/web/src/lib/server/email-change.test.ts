import { beforeEach, expect, test, vi } from 'vitest';

const { calls, send, track, customerOf, search, update } = vi.hoisted(() => {
	const calls: string[] = [];
	return {
		calls,
		send: vi.fn(async (_: { to: string; text: string; replyTo?: string }) => {
			calls.push('notice');
		}),
		track: vi.fn(async () => {}),
		customerOf: vi.fn(async (): Promise<string | null> => 'cus_1'),
		search: vi.fn(async () => ({ data: [] as { id: string }[] })),
		update: vi.fn(async () => ({}))
	};
});
vi.mock('$app/env/private', () => ({ SUPPORT_ADDRESS: 'support@example.com' }));
vi.mock('#lib/server/db/index.ts', () => ({
	db: { delete: () => ({ where: async () => void calls.push('sessions') }) }
}));
vi.mock('#lib/server/email.ts', () => ({ layout: () => '', mailError: () => 'x', send }));
vi.mock('#lib/server/events.ts', () => ({ track }));
vi.mock('#lib/server/billing.ts', () => ({
	customerOf,
	stripe: () => ({ customers: { search, update } })
}));
const { emailChanged } = await import('./email-change.ts');

const u = { id: 'u1', email: 'new@example.org', locale: null };
beforeEach(() => {
	calls.length = 0;
	vi.clearAllMocks();
});

test('tells the old address first, then ends other sessions and moves the Stripe customer', async () => {
	await emailChanged(u, 'old@example.com', 's1');
	expect(calls).toEqual(['notice', 'sessions']);
	const mail = send.mock.calls[0][0];
	expect(mail.to).toBe('old@example.com');
	expect(mail.replyTo).toBe('support@example.com');
	// The old inbox may be someone else's by now: the account ID, never the new address.
	expect(mail.text).toContain('u1');
	expect(mail.text).not.toMatch(/example\.org/);
	expect(update).toHaveBeenCalledWith('cus_1', { email: 'new@example.org' });
	expect(track).toHaveBeenCalledWith('email_changed', 'u1');
});

test('finds the customer of an abandoned checkout by its metadata', async () => {
	customerOf.mockResolvedValueOnce(null);
	search.mockResolvedValueOnce({ data: [{ id: 'cus_2' }] });
	await emailChanged(u, 'old@example.com', 's1');
	expect(search).toHaveBeenCalledWith({ query: "metadata['user_id']:'u1'" });
	expect(update).toHaveBeenCalledWith('cus_2', { email: 'new@example.org' });
});

test('a learner who never went to checkout has no Stripe customer to move', async () => {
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
	expect(calls).toEqual(['sessions']);
	expect(track).toHaveBeenCalled();
	expect(log).toHaveBeenCalledTimes(2);
	log.mockRestore();
});
