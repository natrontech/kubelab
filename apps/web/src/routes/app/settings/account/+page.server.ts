import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, eq, gt, inArray, isNull } from 'drizzle-orm';
import { FRESH_SIGN_IN, auth, socialProviders } from '#lib/server/auth.ts';
import { purgeAccount } from '#lib/server/account.ts';
import { BillingError, cancelForDeletion, checkDeletion } from '#lib/server/billing.ts';
import { db } from '#lib/server/db/index.ts';
import { account, environment, workshop } from '#lib/server/db/schema.ts';
import { activeEnv, onHold } from '#lib/server/lab.ts';
import { withNext } from '#lib/next.ts';

// Our hooks (auth.ts) write their messages for learners. Better Auth's get plain ones here.
const OURS = ['SESSION_NOT_FRESH', 'DISPOSABLE_EMAIL', 'TOO_MANY_CODES', 'EMAIL_CHANGE_REFUSED'];
function changeError(e: APIError) {
	const code = String(e.body?.code ?? '');
	const message = String(e.body?.message ?? '');
	if (OURS.includes(code)) return message;
	// auth.ts answers every failed code this way, so a taken address looks like a free one.
	if (code === 'INVALID_OTP')
		return 'That code is wrong or expired. Check your email, or send a new code.';
	if (code === 'INVALID_EMAIL') return 'Enter an address like name@example.com.';
	if (message === 'Email is the same') return 'That is your address already.';
	if (message === 'Email already in use') return 'Another account uses this address.';
	if (e.statusCode === 429) return 'Too many tries. Wait a minute, then try again.';
	return 'That did not work. Try again.';
}
const address = (f: FormData) =>
	String(f.get('email') ?? '')
		.trim()
		.toLowerCase();

export const load = async ({ locals }) => {
	const linked = await db
		.select({ id: account.id, provider: account.providerId })
		.from(account)
		.where(eq(account.userId, locals.user!.id));
	return {
		email: locals.user!.email,
		// Changing the address needs a recent sign-in. auth.ts decides; this only picks what to offer.
		fresh: Date.now() - new Date(locals.session!.createdAt).getTime() < FRESH_SIGN_IN,
		social: socialProviders.map((p) => ({
			id: p,
			account: linked.find((a) => a.provider === p)?.id ?? null
		}))
	};
};

export const actions = {
	// A stale sign-in: sign out, and the sign-in page returns here.
	reauth: async ({ request }) => {
		await auth.api.signOut({ headers: request.headers });
		redirect(303, withNext('/login', '/app/settings/account'));
	},

	// Through the auth API, so a direct call to it meets the same rules (auth.ts).
	emailCode: async ({ request }) => {
		const f = await request.formData();
		const email = address(f);
		try {
			await auth.api.requestEmailChangeEmailOTP({
				body: { newEmail: email },
				headers: request.headers
			});
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			const stale = e.body?.code === 'SESSION_NOT_FRESH';
			return fail(e.statusCode, { change: { email, error: changeError(e), stale } });
		}
		return { change: { email, sent: true, resent: f.get('resend') === '1' } };
	},

	changeEmail: async ({ request }) => {
		const f = await request.formData();
		const email = address(f);
		const otp = String(f.get('code') ?? '').replace(/\s/g, '');
		try {
			await auth.api.changeEmailEmailOTP({
				body: { newEmail: email, otp },
				headers: request.headers
			});
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			return fail(e.statusCode, { change: { email, error: changeError(e), sent: true } });
		}
		return { change: { email, done: true } };
	},

	unlink: async ({ request }) => {
		const accountId = String((await request.formData()).get('account') ?? '');
		try {
			await auth.api.unlinkAccount({ body: { accountId }, headers: request.headers });
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			return fail(400, {
				social: {
					error: 'That did not work. If you signed in a while ago, sign in again first.'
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
		// Deleting the account would delete the quarantined machine and its evidence.
		if (await onHold(u.id))
			return fail(409, {
				del: { error: 'Your account is on hold. Write to support@kubelab.ch.' }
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
		// A session alone must not be enough: a recent sign-in proves more than a stolen cookie.
		if (Date.now() - locals.session!.createdAt.getTime() > FRESH_SIGN_IN)
			return fail(403, {
				del: { error: 'Sign out and sign in again, then delete within 10 minutes.' }
			});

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
