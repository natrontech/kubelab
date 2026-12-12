import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { address, forUs, spam, verifySvix } from './inbound.ts';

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

describe('forUs', () => {
	it('takes mail to the domain or a subdomain, also in copy or forwarded', () => {
		expect(forUs({ to: ['support@kubelab.ch'] }, 'kubelab.ch')).toBe(true);
		expect(forUs({ to: ['Support <Support@KubeLab.ch>'] }, 'kubelab.ch')).toBe(true);
		expect(forUs({ to: ['x@mail.kubelab.ch'] }, 'kubelab.ch')).toBe(true);
		expect(forUs({ to: ['a@other.test'], cc: ['support@kubelab.ch'] }, 'kubelab.ch')).toBe(
			true
		);
		expect(
			forUs({ to: ['a@other.test'], received_for: ['support@kubelab.ch'] }, 'kubelab.ch')
		).toBe(true);
	});
	it("leaves another product's mail and look-alike domains out", () => {
		expect(forUs({ to: ['notices@briefr.example'] }, 'kubelab.ch')).toBe(false);
		expect(forUs({ to: ['a@notkubelab.ch', 'b@kubelab.ch.evil.test'] }, 'kubelab.ch')).toBe(
			false
		);
		expect(forUs({}, 'kubelab.ch')).toBe(false);
		expect(forUs({ to: 'support@kubelab.ch' }, 'kubelab.ch')).toBe(false);
	});
});

describe('spam', () => {
	const mail = { from: 'ada@example.test', account: false, known: false, attachments: 0 };
	it('files strangers who write from a no-reply address, whatever DMARC says', () => {
		for (const from of [
			'no-reply@shortlink.example',
			'noreply@x.test',
			'do_not_reply@x.test',
			''
		])
			expect(spam({ ...mail, from, dmarc: 'pass' }), from).toBe(true);
	});
	it('files a file from a stranger nobody vouches for', () => {
		expect(spam({ ...mail, attachments: 1, dmarc: 'gray' })).toBe(true);
		// No API key, no verdict.
		expect(spam({ ...mail, attachments: 1 })).toBe(true);
	});
	it('files a mail that fails DMARC, whoever the From says it is', () => {
		expect(spam({ ...mail, account: true, dmarc: 'fail' })).toBe(true);
		expect(spam({ ...mail, known: true, dmarc: 'fail' })).toBe(true);
	});
	it('leaves the rest in the inbox', () => {
		expect(spam({ ...mail, dmarc: 'gray' })).toBe(false);
		expect(spam(mail)).toBe(false);
		expect(spam({ ...mail, from: 'norbert@x.test' })).toBe(false);
		// A PDF from a private address that passes DMARC: a withdrawal, an order.
		expect(spam({ ...mail, attachments: 1, dmarc: 'pass' })).toBe(false);
		expect(spam({ ...mail, account: true, attachments: 2, dmarc: 'gray' })).toBe(false);
		// An earlier mail from this address is in the inbox.
		expect(spam({ ...mail, known: true, attachments: 1, dmarc: 'gray' })).toBe(false);
	});
});

describe('address', () => {
	it('reads bare and named addresses', () => {
		expect(address('Ada@Example.test')).toBe('ada@example.test');
		expect(address('Ada Lovelace <ada@example.test>')).toBe('ada@example.test');
		expect(address('nobody')).toBe('');
	});
});
