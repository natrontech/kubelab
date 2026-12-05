import { describe, expect, it } from 'vitest';
import { ResendError, sendResend } from './resend.ts';

const mail = {
	from: 'KubeLab <hello@kubelab.ch>',
	to: 'ada@example.test',
	subject: 'Hi',
	text: 'Body',
	replyTo: 'support@kubelab.ch',
	headers: { 'List-Unsubscribe': '<https://kubelab.ch/u>' }
};

describe('sendResend', () => {
	it('posts the mail with the key, in Resend field names', async () => {
		let seen: { url: string; init: RequestInit } | undefined;
		await sendResend('re_test', mail, (async (url: string, init: RequestInit) => {
			seen = { url, init };
			return new Response('{"id":"1"}', { status: 200 });
		}) as typeof fetch);
		expect(seen?.url).toBe('https://api.resend.com/emails');
		expect((seen?.init.headers as Record<string, string>).authorization).toBe('Bearer re_test');
		expect(JSON.parse(String(seen?.init.body))).toEqual({
			from: mail.from,
			to: ['ada@example.test'],
			subject: 'Hi',
			text: 'Body',
			reply_to: 'support@kubelab.ch',
			headers: mail.headers
		});
	});

	it('throws the status and error name, never the message', async () => {
		const refuse = (async () =>
			new Response('{"name":"validation_error","message":"ada@example.test is invalid"}', {
				status: 422
			})) as unknown as typeof fetch;
		const e = await sendResend('re_test', mail, refuse).catch((x) => x);
		expect(e).toBeInstanceOf(ResendError);
		expect(e.code).toBe('422 validation_error');
		expect(e.message).not.toContain('ada@');
	});
});
