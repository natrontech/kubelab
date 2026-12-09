// What an admin does about a lab or an account: stop, suspend, quarantine, dismiss a flag. Shared by the
// fleet page, the user pages and /admin/fleet/actions.json. Every action writes its audit row
// first (events.ts) and returns what to tell the admin.
import { APIError } from 'better-auth/api';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { environment, labFlag, user } from '#lib/server/db/schema.ts';
import { auth } from '#lib/server/auth.ts';
import { activeEnv, stopEnv } from '#lib/server/lab.ts';
import { stopRenewals } from '#lib/server/billing.ts';
import { audit } from '#lib/server/events.ts';
import type { Via } from '#lib/server/admin-act.ts';

export type Outcome = { done: string } | { status: number; error: string };
type Admin = { id: string };

/** Hours a quarantined VM is kept before deletion. Hetzner bills each started hour. */
export const QUARANTINE_HOURS = 24;
export const MAX_QUARANTINE_HOURS = 168;

const isUuid = (s: string) =>
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** `via` marks a call from the admin MCP: `{ via: 'mcp', client }`. */
export async function stopLab(admin: Admin, userId: string, via: Via = {}): Promise<Outcome> {
	const env = await activeEnv(userId);
	if (!env) return { status: 400, error: 'No lab is running for this account.' };
	if (env.state === 'stopping') return { status: 400, error: 'The lab is stopping already.' };
	await audit('admin_stop_lab', admin.id, { user: userId, ...via });
	await stopEnv(userId);
	return { done: 'The lab stops now. Its work is saved like at a normal stop.' };
}

/** Better Auth's ban: signs the account out. The lab stops, its archive stays (ADR 0004). */
export async function suspend(admin: Admin, userId: string, headers: Headers): Promise<Outcome> {
	if (userId === admin.id) return { status: 400, error: 'You cannot suspend your own account.' };
	const [t] = await db.select({ role: user.role }).from(user).where(eq(user.id, userId));
	if (!t) return { status: 404, error: 'No account with this ID.' };
	if (t.role === 'admin') return { status: 400, error: 'Remove the admin role first.' };
	await audit('admin_ban', admin.id, { user: userId });
	try {
		await auth.api.banUser({ body: { userId, banReason: 'Suspended by an admin' }, headers });
	} catch (e) {
		if (e instanceof APIError) return { status: 400, error: e.body?.message ?? e.message };
		throw e;
	}
	await stopEnv(userId);
	const done = 'Account suspended. Its sessions are signed out and its lab stops.';
	try {
		const n = await stopRenewals(userId);
		return { done: n ? `${done} Its subscription stops renewing.` : done };
	} catch (e) {
		console.error('suspend: stopping renewals failed', e);
		return {
			status: 502,
			error: `${done} Stripe did not answer: cancel its subscription in Stripe.`
		};
	}
}

class Gone extends Error {}

/**
 * Stops the lab and keeps its VM for evidence (ADR 0021). Egress ends at once (the gateway's
 * egress set skips it), the orchestrator archives the VM to evidence/, takes its agent key and
 * never recycles it, and deletes it after `hours`. The learner's saved lab stays as it was.
 */
export async function quarantine(
	admin: Admin,
	envId: string,
	hours = QUARANTINE_HOURS
): Promise<Outcome> {
	if (!isUuid(envId)) return { status: 400, error: 'Not a lab ID.' };
	if (!(Number.isInteger(hours) && hours >= 1 && hours <= MAX_QUARANTINE_HOURS))
		return { status: 400, error: `Keep it 1 to ${MAX_QUARANTINE_HOURS} hours.` };
	const [e] = await db
		.select({ user: environment.userId, vm: environment.vmId, state: environment.state })
		.from(environment)
		.where(eq(environment.id, envId));
	if (!e?.vm || !['provisioning', 'ready'].includes(e.state))
		return { status: 400, error: 'Only a running lab on a machine can be quarantined.' };
	await audit('admin_quarantine_vm', admin.id, { user: e.user, env: envId, vm: e.vm, hours });
	try {
		await db.transaction(async (tx) => {
			// One transaction: the orchestrator sees the stop and the quarantine together,
			// so its release never recycles a VM this marks.
			const vm = await tx.execute(sql`update vm set
				quarantine_until = now() + make_interval(hours => ${hours}), updated_at = now()
				where id = ${e.vm} and env_id = ${envId} and state not in ('deleting', 'deleted')
				returning id`);
			const env = await tx.execute(sql`update environment set state = 'stopping',
				error = 'quarantined', persist = false, stopped_at = now(), updated_at = now()
				where id = ${envId} and vm_id = ${e.vm} and state in ('provisioning', 'ready')
				returning id`);
			if (!vm.length || !env.length) throw new Gone();
		});
	} catch (err) {
		if (err instanceof Gone)
			return { status: 409, error: 'The lab stopped or moved meanwhile. Nothing changed.' };
		throw err;
	}
	return {
		done: `Machine quarantined for ${hours} h: no internet, files archived as evidence, then deleted. The lab stops now.`
	};
}

/** Ends a quarantine early: the orchestrator deletes the VM on its next pass. */
export async function endQuarantine(admin: Admin, vmId: string): Promise<Outcome> {
	if (!isUuid(vmId)) return { status: 400, error: 'Not a machine ID.' };
	await audit('admin_end_quarantine', admin.id, { vm: vmId });
	const r = await db.execute(sql`update vm set quarantine_until = now(), updated_at = now()
		where id = ${vmId} and state = 'quarantined' returning id`);
	if (!r.length)
		return {
			status: 400,
			error: 'This machine is not in quarantine, or its archive still runs.'
		};
	return { done: 'The machine is deleted within seconds.' };
}

/** A flag an admin looked into: it stays dismissed for this lab (ADR 0021), a terminal flag until a new line (ADR 0026). */
export async function dismissFlag(admin: Admin, flagId: string): Promise<Outcome> {
	if (!isUuid(flagId)) return { status: 400, error: 'Not a flag ID.' };
	const open = and(eq(labFlag.id, flagId), isNull(labFlag.dismissedAt));
	const [f] = await db
		.select({ user: labFlag.userId, rule: labFlag.rule })
		.from(labFlag)
		.where(open);
	if (!f) return { status: 400, error: 'This flag is dismissed already.' };
	await audit('admin_dismiss_flag', admin.id, { flag: flagId, user: f.user, rule: f.rule });
	await db.update(labFlag).set({ dismissedAt: new Date(), dismissedBy: admin.id }).where(open);
	return {
		done:
			f.rule === 'terminal_rule'
				? 'Flag dismissed. A terminal line it has not stored opens it again.'
				: 'Flag dismissed. It stays dismissed for this lab.'
	};
}
