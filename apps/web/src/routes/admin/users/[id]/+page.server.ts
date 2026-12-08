import { error, fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import { auth } from '#lib/server/auth.ts';
import { activeEnv } from '#lib/server/lab.ts';
import { findUser, userDetail } from '#lib/server/admin-read.ts';
import { quarantine, stopLab } from '#lib/server/moderation.ts';
import { labFlags } from '#lib/server/fleet.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { audit } from '#lib/server/events.ts';
import {
	ActError,
	MAX_HOURS,
	addHours,
	refused,
	resendVerification
} from '#lib/server/admin-act.ts';
import { dropAssignments } from '#lib/server/workshop.ts';

// One learner, for support: names and emails show because an admin opened this account.
export const load = async ({ locals, params }) => {
	const me = requireAdmin(locals);
	const u = await findUser(params.id);
	if (!u) error(404, 'No account with this ID.');
	// Flags stay on this page: userDetail also feeds the admin MCP, and flags carry evidence.
	const [detail, flags] = await Promise.all([userDetail(u), labFlags(u.id)]);
	return { self: u.id === me.id, ...detail, flags, maxHours: MAX_HOURS };
};

async function target(locals: App.Locals, params: { id: string }) {
	const me = requireAdmin(locals);
	const u = await findUser(params.id);
	if (!u) error(404, 'No account with this ID.');
	return { me, u };
}

export const actions = {
	verify: async ({ locals, params }) => {
		const { me, u } = await target(locals, params);
		try {
			await resendVerification(me.id, u.id);
		} catch (e) {
			return refused(e);
		}
		// The mail goes out unless the hourly limit (5 per address) is reached.
		return { done: `Confirmation mail requested for ${u.email}. At most 5 go out an hour.` };
	},

	stop: async ({ locals, params }) => {
		const { me, u } = await target(locals, params);
		const r = await stopLab(me, u.id);
		return 'error' in r ? fail(r.status, { error: r.error }) : r;
	},

	quarantine: async ({ locals, params }) => {
		const { me, u } = await target(locals, params);
		const env = await activeEnv(u.id);
		if (!env) return fail(400, { error: 'No lab is running for this account.' });
		const r = await quarantine(me, env.id);
		return 'error' in r ? fail(r.status, { error: r.error }) : r;
	},

	hours: async ({ locals, params, request }) => {
		const { me, u } = await target(locals, params);
		const raw = String((await request.formData()).get('hours') ?? '').trim();
		const hours = /^\d{1,3}$/.test(raw) ? Number(raw) : NaN;
		if (!(hours >= 1 && hours <= MAX_HOURS))
			return fail(400, {
				error: `Enter whole hours from 1 to ${MAX_HOURS}.`,
				field: 'hours' as const,
				value: raw
			});
		try {
			await addHours(me.id, u.id, hours);
		} catch (e) {
			if (e instanceof ActError)
				return fail(e.status, { error: e.message, field: 'hours' as const, value: raw });
			throw e;
		}
		return { done: `Added ${hours} h for this month.` };
	},

	// Our own action, not Better Auth's set-role: that one knows only admin and user.
	trainer: async ({ locals, params, request }) => {
		const { me, u } = await target(locals, params);
		const on = Boolean((await request.formData()).get('on'));
		if (u.role === 'admin') return fail(400, { error: 'Admins run every workshop already.' });
		await audit(on ? 'admin_make_trainer' : 'admin_remove_trainer', me.id, { user: u.id });
		await db.transaction(async (tx) => {
			await tx
				.update(user)
				.set({ role: on ? 'trainer' : 'user' })
				.where(and(eq(user.id, u.id), sql`coalesce(${user.role}, 'user') <> 'admin'`));
			if (!on) await dropAssignments(u.id, tx);
		});
		return {
			done: on ? 'This account is a trainer now.' : 'This account is no longer a trainer.'
		};
	},

	impersonate: async ({ locals, params, request }) => {
		const { me, u } = await target(locals, params);
		if (u.id === me.id) return fail(400, { error: 'You cannot sign in as yourself.' });
		if (u.role === 'admin')
			return fail(403, { error: 'Admins cannot sign in as another admin.' });
		if (u.banned) return fail(400, { error: 'Unsuspend the account first.' });
		await audit('admin_impersonate', me.id, { user: u.id });
		try {
			await auth.api.impersonateUser({ body: { userId: u.id }, headers: request.headers });
		} catch (e) {
			if (e instanceof APIError) return fail(400, { error: e.body?.message ?? e.message });
			throw e;
		}
		redirect(303, '/app');
	}
};
