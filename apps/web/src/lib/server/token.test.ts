import { expect, it } from 'vitest';
import { signTerminalToken } from './token.ts';

it('matches the Go vector in services/lab/internal/token', () => {
	expect(signTerminalToken('test-secret', 'e', 'u', 2000000000)).toBe(
		'djE6ZTp1OjIwMDAwMDAwMDA.S4rDlYjt6_Yz42fozj9iRyxDoN0OByHZ7Ga8QCj7Fa8'
	);
});
