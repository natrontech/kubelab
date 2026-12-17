import { expect, test, vi } from 'vitest';

vi.mock('#lib/server/db/index.ts', () => ({ db: {} }));
const { kind, scrub, summary } = await import('./errors.ts');

test('scrub drops what could identify a person or a secret', () => {
	const cases: [string, string][] = [
		[
			`Unexpected token 'n', "not json" is not valid JSON`,
			`Unexpected token 'n', "…" is not valid JSON`
		],
		['no user ada@example.test', 'no user <email>'],
		['GET /api/env?token=abc&email=x failed', 'GET /api/env?… failed'],
		['vm 3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6b gone', 'vm <id> gone'],
		['connect ECONNREFUSED 10.0.0.12:5432', 'connect ECONNREFUSED <ip>:<n>'],
		['from 2a01:4f8:c17::1 refused', 'from <ip> refused'],
		['bad key abcDEF0123456789ghiJKL0123456789', 'bad key <token>'],
		['relation "vm" does not exist', 'relation "vm" does not exist'],
		['  ', '(no message)']
	];
	for (const [raw, want] of cases) expect(scrub(raw)).toBe(want);
	expect(scrub('x'.repeat(20) + ' '.repeat(5) + 'y '.repeat(400)).length).toBe(300);
});

test('kind prefers a short code over the class name', () => {
	expect(kind(Object.assign(new Error('x'), { code: '23505' }))).toBe('23505');
	expect(kind(new SyntaxError('x'))).toBe('SyntaxError');
	expect(kind(Object.assign(new Error('x'), { code: 'a b c' }))).toBe('Error');
	expect(kind('thrown string')).toBe('string');
});

test('summary leads with the cause a query error wraps', () => {
	const cause = Object.assign(new Error('time zone "Asia/Calcutta" not recognized'), {
		code: '22023'
	});
	const e = new Error(
		'Failed query: select "xp_event"."created_at" from "xp_event"\nparams: Ada Lovelace,Asia/Calcutta',
		{ cause }
	);
	expect(summary(e)).toEqual({
		name: '22023',
		message:
			'time zone "…" not recognized · Failed query: select "xp_event"."created_at" from "xp_event"'
	});
	expect(summary(new TypeError('x'))).toEqual({ name: 'TypeError', message: 'x' });
});
