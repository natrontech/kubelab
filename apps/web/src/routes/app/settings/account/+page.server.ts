import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, eq, gt, inArray, isNull } from 'drizzle-orm';
import { FRESH_SIGN_IN, auth, socialProviders } from '#lib/server/auth.ts';
import { purgeAccount } from '#lib/server/account.ts';
import { BillingError, cancelForDeletion, checkDeletion } from '#lib/server/billing.ts';
import { db } from '#lib/server/db/index.ts';
import { account, environment, workshop } from '#lib/server/db/schema.ts';
import { activeEnv, onHold } from '#lib/server/lab.ts';

export const load = async ({ locals }) => {
	const linked = await db
		.select({ id: account.id, provider: account.providerId })
		.from(account)
		.where(eq(account.userId, locals.user!.id));
	return {
		email: locals.user!.email,
		social: socialProviders.map((p) => ({
			id: p,
			account: linked.find((a) => a.provider === p)?.id ?? null
		}))
	};
};

export const actions = {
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
