import type { Session } from '#lib/server/auth.ts';

declare global {
	namespace App {
		interface Locals {
			user?: Session['user'];
			session?: Session['session'];
			/** An admin without a passkey: no /admin, no site-admin power (ADR 0011). */
			passkeyMissing?: boolean;
		}
	}
}

export {};
