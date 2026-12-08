import { describe, expect, it, vi } from 'vitest';
import { cached } from './cache.ts';

describe('cached', () => {
	it('answers with the expired copy while a fresh one computes, and keeps it if that fails', async () => {
		vi.useFakeTimers();
		let n = 0;
		const fn = vi.fn(async () => {
			n++;
			if (n === 3) throw new Error('down');
			return n;
		});
		expect(await cached('k', 1000, fn)).toBe(1);
		expect(await cached('k', 1000, fn)).toBe(1);
		expect(fn).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(1001);
		expect(await cached('k', 1000, fn)).toBe(1); // stale answer, refresh started
		expect(await cached('k', 1000, fn)).toBe(2);
		vi.advanceTimersByTime(1001);
		expect(await cached('k', 1000, fn)).toBe(2); // refresh fails
		await Promise.resolve();
		expect(await cached('k', 1000, fn)).toBe(2); // old copy kept, retried
		expect(await cached('k', 1000, fn)).toBe(4);
		vi.useRealTimers();
	});
});
