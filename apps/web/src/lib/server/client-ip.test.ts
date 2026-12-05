import { getIP } from 'better-auth/api';
import { expect, test } from 'vitest';
import { ipAddress } from './client-ip.ts';

const ip = (xff: string) =>
	getIP(new Headers({ 'x-forwarded-for': xff }), { advanced: { ipAddress } } as never);

test('the rate limit keys on the address Traefik saw', () => {
	expect(ip('203.0.113.5')).toBe('203.0.113.5');
	// A client-sent entry comes first; Traefik appends the real one.
	expect(ip('198.51.100.8, 203.0.113.5')).toBe('203.0.113.5');
	// IPv6 counts per /64, so one host cannot rotate through its addresses.
	expect(ip('2001:db8::1')).toBe(ip('2001:db8::2'));
});
