import { describe, expect, it } from 'vitest';
import { mark, urlGoals } from './goals.ts';

describe('urlGoals', () => {
	it('counts a confirmed email sign-up and drops the marker', () => {
		const r = urlGoals(new URL('https://x.test/app?welcome=email'));
		expect(r.goals).toEqual([['Email verified', { method: 'email' }]]);
		expect(r.clean?.href).toBe('https://x.test/app');
	});
	it('counts a provider sign-up as sign-up and confirmation', () => {
		const r = urlGoals(new URL('https://x.test/pricing?checkout=pro-month&welcome=social'));
		expect(r.goals.map(([n]) => n)).toEqual(['Sign up', 'Email verified']);
		expect(r.clean?.search).toBe('?checkout=pro-month');
	});
	it('counts an upgrade once: the plan marker goes, checkout=done stays', () => {
		const r = urlGoals(new URL('https://x.test/app/settings/billing?checkout=done&plan=pro'));
		expect(r.goals).toEqual([['Upgrade', { plan: 'pro' }]]);
		expect(r.clean?.search).toBe('?checkout=done');
		expect(urlGoals(r.clean!).goals).toEqual([]);
	});
	it('counts an hour pack as its own goal, not as an upgrade', () => {
		const r = urlGoals(new URL('https://x.test/app/settings/billing?checkout=done&plan=hours'));
		expect(r.goals).toEqual([['Buy hours', {}]]);
	});
	it('ignores a plan without a finished checkout', () => {
		expect(urlGoals(new URL('https://x.test/signup?plan=team'))).toEqual({
			goals: [],
			clean: null
		});
	});
});

describe('mark', () => {
	it('appends to paths with and without a query', () => {
		expect(mark('/app', 'welcome', 'email')).toBe('/app?welcome=email');
		expect(mark('/pricing?checkout=pass', 'welcome', 'email')).toBe(
			'/pricing?checkout=pass&welcome=email'
		);
	});
});
