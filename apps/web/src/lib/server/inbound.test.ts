import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { address, verifySvix } from './inbound.ts';

const secret = 'whsec_' + Buffer.from('test-secret-0123456789').toString('base64');
const body = '{"type":"email.received"}';
const sign = (id: string, ts: number, b = body) =>
	'v1,' +
	createHmac('sha256', Buffer.from('test-secret-0123456789'))
		.update(`${id}.${ts}.${b}`)
		.digest('base64');
const headers = (sig: string, ts: number) =>
	new Headers({ 'svix-id': 'msg_1', 'svix-timestamp': String(ts), 'svix-signature': sig });
const now = 1_800_000_000_000;
const ts = now / 1000;

describe('verifySvix', () => {
	it('accepts a valid signature, also among several', () => {
		expect(verifySvix(secret, body, headers(sign('msg_1', ts), ts), now)).toBe(true);
		expect(verifySvix(secret, body, headers(`v1,AAAA ${sign('msg_1', ts)}`, ts), now)).toBe(
			true
		);
	});
	it('refuses a changed body, a wrong id and a wrong secret', () => {
		expect(verifySvix(secret, body + ' ', headers(sign('msg_1', ts), ts), now)).toBe(false);
		expect(verifySvix(secret, body, headers(sign('msg_2', ts), ts), now)).toBe(false);
		expect(verifySvix('whsec_b3RoZXI=', body, headers(sign('msg_1', ts), ts), now)).toBe(false);
	});
	it('refuses old timestamps and missing headers', () => {
		expect(verifySvix(secret, body, headers(sign('msg_1', ts - 600), ts - 600), now)).toBe(
			false
		);
		expect(verifySvix(secret, body, new Headers(), now)).toBe(false);
	});
});

describe('address', () => {
	it('reads bare and named addresses', () => {
		expect(address('Ada@Example.test')).toBe('ada@example.test');
		expect(address('Ada Lovelace <ada@example.test>')).toBe('ada@example.test');
		expect(address('nobody')).toBe('');
	});
});
