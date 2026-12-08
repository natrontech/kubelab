import { expect, test, vi } from 'vitest';

// Every neighbour is faked: this test is about two calls and their order.
const { order, discardLab, chain } = vi.hoisted(() => {
	const order: string[] = [];
	// db.update(x).set(y).where(z) and db.execute(q): each step returns the same fake.
	const chain: unknown = new Proxy(() => chain, {
		get: (_, k) => (k === 'then' ? undefined : chain)
	});
	return { order, chain, discardLab: vi.fn(async () => void order.push('saved lab')) };
});
vi.mock('$app/env/private', () => ({ ORIGIN: 'http://localhost' }));
vi.mock('#lib/server/db/index.ts', () => ({ db: chain, alone: chain }));
vi.mock('#lib/server/auth.ts', () => ({
	auth: {
		$context: Promise.resolve({
			internalAdapter: { deleteUser: async () => void order.push('user') }
		})
	}
}));
vi.mock('#lib/server/billing.ts', () => ({ BillingError: Error, cancelForDeletion: vi.fn() }));
vi.mock('#lib/server/email.ts', () => ({ layout: vi.fn(), send: vi.fn() }));
vi.mock('#lib/server/events.ts', () => ({ track: vi.fn() }));
vi.mock('#lib/server/errors.ts', () => ({ oldServerErrors: vi.fn() }));
vi.mock('#lib/server/mcp/oauth.ts', () => ({ unusedClients: vi.fn() }));
vi.mock('#lib/server/lab.ts', () => ({ ACTIVE: [], bonusPrefix: (id: string) => id, discardLab }));
const { purgeAccount } = await import('./account.ts');

test('deleting an account discards the saved lab first, and a failing gateway does not keep the account', async () => {
	await purgeAccount('u1');
	expect(discardLab).toHaveBeenCalledWith('u1');
	expect(order).toEqual(['saved lab', 'user']);

	order.length = 0;
	discardLab.mockRejectedValueOnce(new Error('gateway down'));
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	await purgeAccount('u2');
	expect(order).toEqual(['user']);
	expect(log).toHaveBeenCalledOnce();

	// The nightly jobs delete many accounts in a row: after a failure the next ones
	// do not wait for the gateway again. Five minutes later it gets its next try.
	vi.useFakeTimers({ toFake: ['Date'] });
	discardLab.mockClear();
	await purgeAccount('u3');
	expect(discardLab).not.toHaveBeenCalled();
	vi.setSystemTime(Date.now() + 5 * 60_000);
	await purgeAccount('u4');
	expect(discardLab).toHaveBeenCalledWith('u4');
	vi.useRealTimers();
});
