import { describe, expect, it } from 'vitest';
import { refusedSession, signInError } from './mfa.ts';

describe('refusedSession', () => {
	const fresh = { role: 'admin', passkey: false };
	const admin = { role: 'admin', passkey: true };
	it('makes an admin without a passkey prove the mailbox', () => {
		for (const p of ['/sign-in/social', '/callback/github', '/sign-in/email', '/sign-in/x'])
			expect(refusedSession(p, fresh)).toBe('admin-email-first');
		for (const p of ['/magic-link/verify', '/sign-in/email-otp', '/verify-email'])
			expect(refusedSession(p, fresh)).toBe('');
	});
	it('lets an admin with a passkey sign in only with it', () => {
		for (const p of ['/sign-in/email-otp', '/magic-link/verify', '/callback/github'])
			expect(refusedSession(p, admin)).toBe('admin-passkey');
		expect(refusedSession('/passkey/verify-authentication', admin)).toBe('');
	});
	it('changes nothing for a learner', () =>
		expect(refusedSession('/callback/github', { role: 'user', passkey: false })).toBe(''));
	it('matches whole paths only', () =>
		expect(refusedSession('/sign-in/email-otp-x', fresh)).toBe('admin-email-first'));
});

describe('signInError', () => {
	it('is empty without an error', () => expect(signInError(null)).toBe(''));
	it('explains a refused admin sign-in', () =>
		expect(signInError('unable_to_create_session')).toMatch(/passkey/));
	it('says a sign-in link expired or was used', () =>
		expect(signInError('INVALID_TOKEN')).toMatch(/expired or was already used/));
	it('has a fallback', () => expect(signInError('state_mismatch')).toMatch(/did not work/));
});
