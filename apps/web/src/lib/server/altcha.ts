import altcha from 'altcha-lib/frameworks/sveltekit';
import type { RequestEvent } from '@sveltejs/kit';
import { building, dev } from '$app/env';
import { ALTCHA_HMAC_KEY } from '$app/env/private';

// Self-hosted proof of work on sign-up. No third party, no cookies.
// ponytail: replay protection is per process (in-memory store in the lib).
if (!ALTCHA_HMAC_KEY && !dev && !building)
	throw new Error('ALTCHA_HMAC_KEY is required outside local dev.');

export const captchaEnabled = Boolean(ALTCHA_HMAC_KEY);

export const captcha = altcha.create({
	hmacSignatureSecret: ALTCHA_HMAC_KEY ?? 'unused',
	createChallengeParameters: () => ({ algorithm: 'SHA-256', cost: 50_000 })
});

/** True when the request carries a valid solution, or when local dev runs without a key (e2e tests). */
export async function captchaPassed(event: RequestEvent) {
	if (!captchaEnabled) return dev;
	return Boolean((await captcha.verifyEvent(event)).verification?.verified);
}
