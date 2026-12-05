import { describe, expect, it } from 'vitest';
import { needsTwoFactorSetup, oneFactorPath, signInError } from './mfa.ts';

describe('oneFactorPath', () => {
	it('flags email link, email code and social sign-in', () => {
		for (const p of [
			'/magic-link/verify',
			'/sign-in/email-otp',
			'/sign-in/social',
			'/callback/github'
		])
			expect(oneFactorPath(p)).toBe(true);
	});
	it('lets password, second-factor and passkey paths through', () => {
		for (const p of [
			'/sign-in/email',
			'/two-factor/verify-totp',
			'/two-factor/verify-backup-code',
			'/passkey/verify-authentication',
			'/change-password',
			undefined
		])
			expect(oneFactorPath(p)).toBe(false);
	});
	it('matches whole paths only', () => expect(oneFactorPath('/magic-link/verify-x')).toBe(false));
});

describe('needsTwoFactorSetup', () => {
	it('sends admins without two-factor to set it up', () =>
		expect(needsTwoFactorSetup({ role: 'admin', twoFactorEnabled: false })).toBe(true));
	it('lets admins with two-factor through', () =>
		expect(needsTwoFactorSetup({ role: 'admin', twoFactorEnabled: true })).toBe(false));
	it('keeps it optional for everyone else', () =>
		expect(needsTwoFactorSetup({ role: 'user', twoFactorEnabled: null })).toBe(false));
});

describe('signInError', () => {
	it('is empty without an error', () => expect(signInError(null)).toBe(''));
	it('explains a refused one-factor sign-in', () =>
		expect(signInError('unable_to_create_session')).toMatch(/two-factor/));
	it('has a fallback', () => expect(signInError('state_mismatch')).toMatch(/did not work/));
});
