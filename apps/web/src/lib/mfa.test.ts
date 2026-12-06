import { describe, expect, it } from 'vitest';
import { needsTwoFactorSetup, refusedSession, signInError } from './mfa.ts';

describe('refusedSession', () => {
	const twoFactor = { role: 'user', twoFactorEnabled: true };
	const admin = { role: 'admin', twoFactorEnabled: false };
	it('refuses one-factor paths once two-factor is on, also unknown ones', () => {
		for (const p of [
			'/magic-link/verify',
			'/sign-in/email-otp',
			'/sign-in/social',
			'/callback/github',
			'/verify-email',
			'/some-future-plugin'
		])
			expect(refusedSession(p, twoFactor)).toBe('two-factor');
	});
	it('lets password, second-factor and passkey paths through', () => {
		for (const p of [
			'/sign-in/email',
			'/two-factor/verify-totp',
			'/two-factor/verify-backup-code',
			'/passkey/verify-authentication',
			'/change-password'
		])
			expect(refusedSession(p, twoFactor)).toBe('');
	});
	it('makes an admin without two-factor prove the mailbox first', () => {
		for (const p of [
			'/sign-in/email',
			'/sign-in/social',
			'/callback/google',
			'/sign-in/username'
		])
			expect(refusedSession(p, admin)).toBe('admin-email-first');
		for (const p of [
			'/magic-link/verify',
			'/sign-in/email-otp',
			'/verify-email',
			'/passkey/verify-authentication'
		])
			expect(refusedSession(p, admin)).toBe('');
	});
	it('changes nothing for a learner without two-factor', () =>
		expect(refusedSession('/sign-in/social', { role: 'user' })).toBe(''));
	it('matches whole paths only', () =>
		expect(refusedSession('/sign-in/email-otp-x', admin)).toBe('admin-email-first'));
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
	it('says a sign-in link expired or was used', () =>
		expect(signInError('INVALID_TOKEN')).toMatch(/expired or was already used/));
	it('has a fallback', () => expect(signInError('state_mismatch')).toMatch(/did not work/));
});
