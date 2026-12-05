import { and, asc, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { account, passkey } from '#lib/server/db/schema.ts';

export const load = async ({ locals, url }) => {
	const u = locals.user!;
	const [passkeys, pw] = await Promise.all([
		db
			.select({ id: passkey.id, name: passkey.name, createdAt: passkey.createdAt })
			.from(passkey)
			.where(eq(passkey.userId, u.id))
			.orderBy(asc(passkey.createdAt)),
		db
			.select({ id: account.id })
			.from(account)
			.where(and(eq(account.userId, u.id), eq(account.providerId, 'credential')))
			.limit(1)
	]);
	return {
		passkeys,
		twoFactor: !!u.twoFactorEnabled,
		admin: u.role === 'admin',
		hasPassword: pw.length > 0,
		adminRequired: url.searchParams.get('required') === 'admin' && u.role === 'admin'
	};
};
