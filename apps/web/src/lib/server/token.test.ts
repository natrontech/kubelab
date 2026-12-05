import { expect, it } from 'vitest';
import { signId, signTerminalToken, verifyId } from './token.ts';

it('matches the Go vector in services/lab/internal/token', () => {
	expect(signTerminalToken('test-secret', 'e', 'u', 2000000000)).toBe(
		'djE6ZTp1OjIwMDAwMDAwMDA.S4rDlYjt6_Yz42fozj9iRyxDoN0OByHZ7Ga8QCj7Fa8'
	);
});

it('accepts a signed id only with the same secret and purpose', () => {
	const t = signId('s', 'newsletter', 'abc');
	expect(verifyId('s', 'newsletter', t)).toBe('abc');
	expect(verifyId('other', 'newsletter', t)).toBeNull();
	expect(verifyId('s', 'unsubscribe', t)).toBeNull();
	expect(verifyId('s', 'newsletter', `${t}x`)).toBeNull();
	expect(verifyId('s', 'newsletter', 'abc')).toBeNull();
	expect(verifyId('s', 'newsletter', '')).toBeNull();
});
