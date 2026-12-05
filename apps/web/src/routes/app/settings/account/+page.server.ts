import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { auth, socialProviders } from '#lib/server/auth.ts';
import { BillingError, cancelForDeletion } from '#lib/server/billing.ts';
import { db } from '#lib/server/db/index.ts';
import { account, environment, event, setting, supportMessage } from '#lib/server/db/schema.ts';
import { activeEnv, bonusPrefix } from '#lib/server/lab.ts';

export const load = async ({ locals }) => {
	const linked = await db
		.select({ id: account.id, provider: account.providerId })
		.from(account)
		.where(eq(account.userId, locals.user!.id));
	return {
		email: locals.user!.email,
		hasPassword: linked.some((a) => a.provider === 'credential'),
		social: socialProviders.map((p) => ({
			id: p,
			account: linked.find((a) => a.provider === p)?.id ?? null
		})),
		signInMethods: linked.length
	};
};

export const actions = {
	password: async ({ request }) => {
		const f = await request.formData();
		const currentPassword = String(f.get('current') ?? '');
		const newPassword = String(f.get('new') ?? '');
		if (newPassword.length < 10)
			return fail(400, {
				password: {
					error: 'Use at least 10 characters for the new password.',
					saved: false
				}
			});
		try {
			await auth.api.changePassword({
				body: { currentPassword, newPassword, revokeOtherSessions: true },
				headers: request.headers
			});
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			return fail(400, {
				password: { error: 'Your current password is not correct.', saved: false }
			});
		}
		return { password: { error: '', saved: true } };
	},

	unlink: async ({ request }) => {
		const accountId = String((await request.formData()).get('account') ?? '');
		try {
			await auth.api.unlinkAccount({ body: { accountId }, headers: request.headers });
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			return fail(400, {
				social: {
					error: 'Keep at least one way to sign in. If you signed in a while ago, sign in again first.'
				}
			});
		}
		return { social: { error: '' } };
	},

	delete: async ({ request, locals }) => {
		const u = locals.user!;
		const typed = String((await request.formData()).get('confirm') ?? '').trim();
		if (typed.toLowerCase() !== u.email.toLowerCase())
			return fail(400, { del: { error: 'Type your email address exactly as shown.' } });

		// The lab goes first. Deleting the user removes its environment row, and a VM
		// still attached to it would never be recycled.
		await db
			.update(environment)
			.set({ state: 'stopping', persist: false, updatedAt: new Date() })
			.where(
				and(
					eq(environment.userId, u.id),
					inArray(environment.state, ['requested', 'provisioning', 'ready'])
				)
			);
		if (await activeEnv(u.id))
			return fail(409, {
				del: { error: 'We are stopping your lab. Wait a minute, then delete again.' }
			});

		try {
			await cancelForDeletion(u.id);
		} catch (e) {
			if (e instanceof BillingError) return fail(409, { del: { error: e.message } });
			throw e;
		}

		await auth.api.signOut({ headers: request.headers });
		// Events have no foreign key: keep the counts, drop the link to the person.
		await db.update(event).set({ userId: null }).where(eq(event.userId, u.id));
		await db.delete(supportMessage).where(eq(supportMessage.userId, u.id));
		// Better Auth's own delete endpoint is off; the internal adapter deletes the
		// user, sessions and accounts. Our tables cascade on user_id.
		await (await auth.$context).internalAdapter.deleteUser(u.id);
		// Lab hours an admin added are keyed by user id, without a foreign key.
		await db.delete(setting).where(sql`starts_with(${setting.key}, ${bonusPrefix(u.id)})`);
		redirect(303, '/');
	}
};
