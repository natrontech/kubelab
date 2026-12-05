import { expect, test, vi } from 'vitest';
import { solveChallenge } from 'altcha-lib';
import { deriveKey } from 'altcha-lib/algorithms/pbkdf2';

vi.mock('$app/env', () => ({ building: false, dev: false }));
vi.mock('$app/env/private', () => ({ ALTCHA_HMAC_KEY: 'test-only-key' }));
// A small counter keeps the proof of work to a few steps.
vi.mock('altcha-lib/frameworks/sveltekit', async (orig) => ({
	...(await orig<typeof import('altcha-lib/frameworks/sveltekit')>()),
	randomInt: () => 3
}));
const { captcha, captchaPassed } = await import('./altcha.ts');

test('a solved challenge passes once, from a form the action already read', async () => {
	const challenge = await (await captcha.challengeHandler()).json();
	const solution = await solveChallenge({ challenge, deriveKey });
	const form = new FormData();
	form.set('altcha', btoa(JSON.stringify({ challenge, solution })));
	expect(await captchaPassed(form)).toBe(true);
	expect(await captchaPassed(form)).toBe(false);
	expect(await captchaPassed(new FormData())).toBe(false);
});
