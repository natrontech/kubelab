import { beforeEach, describe, expect, it, vi } from 'vitest';

// narrowFor() reads the switch from the env: a Week Pass price and FREE_NARROW_FROM.
const env = vi.hoisted(() => ({
	PRICING: {} as Record<string, { once?: number; currency: string }>,
	FREE_NARROW_FROM: undefined as Date | undefined
}));
vi.mock('$app/env/private', () => env);
vi.mock('#lib/server/catalog.ts', () => ({ catalog: () => [] }));
const { narrowFor } = await import('./marketing.ts');

describe('narrowFor', () => {
	beforeEach(() => {
		env.PRICING = { week: { once: 1, currency: 'CHF' } };
		env.FREE_NARROW_FROM = new Date('2026-01-01T00:00:00Z');
	});
	it('narrows new accounts and visitors while the switch is on', () => {
		expect(narrowFor({ createdAt: new Date('2026-02-01T00:00:00Z') })).toBe(true);
		expect(narrowFor({ createdAt: '2026-01-01T00:00:00Z' })).toBe(true);
		expect(narrowFor(null)).toBe(true);
		expect(narrowFor()).toBe(true);
	});
	it('keeps the old Free for accounts from before the day', () => {
		expect(narrowFor({ createdAt: new Date('2025-12-31T23:59:59Z') })).toBe(false);
	});
	it('is off without a Week Pass price or without the day', () => {
		env.PRICING = { pro: { once: 1, currency: 'CHF' } };
		expect(narrowFor(null)).toBe(false);
		env.PRICING = { week: { currency: 'CHF' } };
		expect(narrowFor(null)).toBe(false);
		env.PRICING = { week: { once: 1, currency: 'CHF' } };
		env.FREE_NARROW_FROM = undefined;
		expect(narrowFor({ createdAt: new Date() })).toBe(false);
	});
});
