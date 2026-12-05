import altcha, { CappedMap, deriveHmacKeySecret, randomInt } from 'altcha-lib/frameworks/sveltekit';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';
import { building, dev } from '$app/env';
import { ALTCHA_HMAC_KEY } from '$app/env/private';

// Self-hosted proof of work on public forms. No third party, no cookies.
if (!ALTCHA_HMAC_KEY && !dev && !building)
	throw new Error('ALTCHA_HMAC_KEY is required outside local dev.');

export const captchaEnabled = Boolean(ALTCHA_HMAC_KEY);

const secret = ALTCHA_HMAC_KEY ?? 'unused';
const keySecret = await deriveHmacKeySecret(secret);
// A solved challenge passes once. Ids stay until 10'000 newer ones push them out;
// by then the challenge has expired. ponytail: per process, Postgres for a second replica.
const used = new CappedMap<string, boolean>({ maxSize: 10_000 });
const store = {
	get: (k: string) => used.get(k),
	set: (k: string, v: boolean) => void used.set(k, v),
	setIfAbsent: (k: string, v: boolean) => !used.has(k) && Boolean(used.set(k, v))
};

// Parameters from the altcha-lib README: a few seconds in a browser.
export const captcha = altcha.create({
	deriveKey,
	hmacSignatureSecret: secret,
	hmacKeySignatureSecret: keySecret,
	store,
	createChallengeParameters: () => ({
		algorithm: 'PBKDF2/SHA-256',
		cost: 5_000,
		counter: randomInt(5_000, 10_000),
		expiresAt: new Date(Date.now() + 10 * 60_000)
	})
});

/** Checks the `altcha` field of a form the action has already read (the body reads once). */
export async function solved(form: FormData) {
	const r = await captcha.verify(
		String(form.get('altcha') ?? ''),
		deriveKey,
		secret,
		keySecret,
		store
	);
	return Boolean(r.verification?.verified);
}

/** True when the form carries a valid, unused solution, or when local dev runs without a key (e2e). */
export const captchaPassed = (form: FormData) => (captchaEnabled ? solved(form) : dev);
