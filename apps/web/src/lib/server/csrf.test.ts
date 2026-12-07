import { expect, test } from 'vitest';
import { crossSiteForm } from './csrf.ts';

const req = (path: string, init: { method?: string; type?: string; origin?: string }) => {
	const headers = new Headers();
	if (init.type) headers.set('content-type', init.type);
	if (init.origin) headers.set('origin', init.origin);
	const url = new URL(path, 'https://kubelab.test');
	return [new Request(url, { method: init.method ?? 'POST', headers }), url] as const;
};
const form = 'application/x-www-form-urlencoded';

test('cross-site form posts are refused, as SvelteKit does', () => {
	for (const init of [
		{ type: form },
		{ type: 'multipart/form-data; boundary=x', origin: 'https://evil.test' },
		{ type: 'TEXT/PLAIN', origin: 'null' },
		{ type: 'application/x-sveltekit-formdata' },
		{},
		{ method: 'DELETE', type: form, origin: 'https://evil.test' }
	])
		expect(crossSiteForm(...req('/workshops', init)), JSON.stringify(init)).toBe(true);
});

test('same-origin posts, reads and JSON pass', () => {
	for (const init of [
		{ type: form, origin: 'https://kubelab.test' },
		{ method: 'GET' },
		{ type: 'application/json' }
	])
		expect(crossSiteForm(...req('/workshops', init)), JSON.stringify(init)).toBe(false);
});

test('only the default action on the one-click path skips the check', () => {
	for (const p of ['/newsletter/unsubscribe', '/mail/unsubscribe', '/de/mail/unsubscribe'])
		expect(crossSiteForm(...req(`${p}?t=x`, { type: form })), p).toBe(false);
	for (const p of [
		'/mail/unsubscribe?/stop&t=x',
		'/de/mail/unsubscribe/',
		'/newsletter/unsubscribe/',
		'/de/newsletter/unsubscribe',
		'/newsletter',
		'/newsletter/unsubscribe?t=x&/remote=abc/save',
		'/newsletter/unsubscribe?/other&t=x'
	])
		expect(crossSiteForm(...req(p, { type: form })), p).toBe(true);
});

test('Claude reaches the OAuth token and revoke endpoints without an Origin, nothing else', () => {
	expect(crossSiteForm(...req('/api/auth/oauth2/token', { type: form }))).toBe(false);
	expect(crossSiteForm(...req('/api/auth/oauth2/revoke', { type: form }))).toBe(false);
	for (const path of [
		'/api/auth/oauth2/consent',
		'/api/auth/oauth2/token/',
		'/admin/connect?/allow'
	])
		expect(crossSiteForm(...req(path, { type: form })), path).toBe(true);
});

test('client registration is JSON, which the form check never blocks', () => {
	expect(crossSiteForm(...req('/api/auth/oauth2/register', { type: 'application/json' }))).toBe(
		false
	);
});
