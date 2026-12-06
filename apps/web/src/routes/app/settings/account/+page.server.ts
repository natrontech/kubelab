import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, eq, gt, inArray, isNull } from 'drizzle-orm';
import { FRESH_SIGN_IN, auth, resetMail, socialProviders } from '#lib/server/auth.ts';
import { purgeAccount } from '#lib/server/account.ts';
import { BillingError, cancelForDeletion, checkDeletion } from '#lib/server/billing.ts';
import { db } from '#lib/server/db/index.ts';
import { account, environment, workshop } from '#lib/server/db/schema.ts';
import { activeEnv } from '#lib/server/lab.ts';
import { forgive, wait as limited } from '#lib/server/limit.ts';

// Form actions call auth.api, which skips Better Auth's rate limit: a stolen session
// could guess the password here without end. Every try counts up front, so parallel
// guesses cannot slip past; a right one is forgiven.
const tooMany = (userId: string) => limited(`password:${userId}`, 10);
const wasRight = (userId: string) => forgive(`password:${userId}`);
const tryLater = (w: number) => `Too many tries. Try again in ${w} minute${w === 1 ? '' : 's'}.`;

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
	password: async ({ request, locals }) => {
		const w = tooMany(locals.user!.id);
		if (w) return fail(429, { password: { error: tryLater(w), saved: false } });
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
		wasRight(locals.user!.id);
		return { password: { error: '', saved: true } };
	},

	// For accounts that sign in by email or GitHub: /forgot-password is closed while signed in.
	// The link goes to the mailbox, so a stolen session alone cannot set a password.
	setPassword: async (event) => {
		const u = event.locals.user!;
		const w = limited(`set-password:${u.id}`, 3);
		if (w) return fail(429, { password: { error: tryLater(w), saved: false } });
		await auth.api.requestPasswordReset({
			body: { email: u.email, redirectTo: '/reset-password' }
		});
		// Only passwordless accounts see this form: saved means the link went out. The mail
		// limit or a failed send would otherwise read as sent.
		try {
			await resetMail(event);
		} catch {
			return fail(503, {
				password: {
					error: 'We could not send the link right now. Try again in an hour.',
					saved: false
				}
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
		const f = await request.formData();
		const typed = String(f.get('confirm') ?? '').trim();
		if (typed.toLowerCase() !== u.email.toLowerCase())
			return fail(400, { del: { error: 'Type your email address exactly as shown.' } });
		// Another admin removes the role first: that change is on record (admin_set_role).
		if (u.role === 'admin')
			return fail(400, {
				del: {
					error: 'Admins cannot delete their account. Ask another admin to remove your admin role first.'
				}
			});
		// The workshop goes with the account: its learners would find the code dead.
		const [open] = await db
			.select({ title: workshop.title })
			.from(workshop)
			.where(
				and(
					eq(workshop.ownerId, u.id),
					isNull(workshop.endedAt),
					gt(workshop.endsAt, new Date())
				)
			)
			.limit(1);
		if (open)
			return fail(409, {
				del: {
					error: `Your workshop "${open.title}" has not ended. End it under Teach first: deleting your account deletes it for its participants.`
				}
			});
		// A session alone must not be enough: whoever has the password confirms with it.
		const [pw] = await db
			.select({ id: account.id })
			.from(account)
			.where(and(eq(account.userId, u.id), eq(account.providerId, 'credential')));
		if (pw) {
			const w = tooMany(u.id);
			if (w) return fail(429, { del: { error: tryLater(w) } });
			try {
				await auth.api.verifyPassword({
					body: { password: String(f.get('password') ?? '') },
					headers: request.headers
				});
			} catch (e) {
				if (!(e instanceof APIError)) throw e;
				return fail(400, { del: { error: 'Your password is not correct.' } });
			}
			wasRight(u.id);
		} else if (Date.now() - locals.session!.createdAt.getTime() > FRESH_SIGN_IN) {
			// No password to ask for: a recent sign-in stands in for it, so a stolen cookie is not enough.
			return fail(403, {
				del: { error: 'Sign out and sign in again, then delete within 10 minutes.' }
			});
		}

		// A team plan blocks the deletion: find out before the lab stops for nothing.
		try {
			await checkDeletion(u.id);
		} catch (e) {
			if (e instanceof BillingError) return fail(409, { del: { error: e.message } });
			throw e;
		}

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
		await purgeAccount(u.id);
		redirect(303, '/');
	}
};
