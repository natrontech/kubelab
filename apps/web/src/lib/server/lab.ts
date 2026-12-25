// Web side of the lab plane: plans, environments, terminal tokens, scripts.
import {
	and,
	count,
	desc,
	eq,
	gt,
	gte,
	inArray,
	isNotNull,
	isNull,
	lt,
	lte,
	notInArray,
	notLike,
	or,
	sql
} from 'drizzle-orm';
import {
	LAB_GATEWAY_API,
	LAB_INTERNAL_TOKEN,
	LAB_TERMINAL_SECRET,
	STAFF_EMAIL_DOMAINS
} from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { settleReferrals } from '#lib/server/referral.ts';
import { paywall } from '#lib/server/events.ts';
import {
	environment,
	labPack,
	member,
	setting,
	subscription,
	user,
	vm,
	workshop,
	workshopMember
} from '#lib/server/db/schema.ts';
import { signTerminalToken } from '#lib/server/token.ts';
import type { EnvStatus } from '#lib/env.svelte.ts';
import { offers, weekForSale } from '#lib/server/marketing.ts';
import {
	better,
	hourPack,
	hoursFrom,
	isStaff,
	packBalance,
	passPlans,
	plans,
	rank,
	type Plan,
	type PlanId,
	type Size
} from '#lib/plans.ts';

export const ACTIVE = ['requested', 'provisioning', 'ready', 'stopping'] as const;

export const terminalToken = (env: string, user: string) =>
	signTerminalToken(LAB_TERMINAL_SECRET, env, user, Math.floor(Date.now() / 1000) + 60);

export async function planFor(
	userId: string,
	q: Pick<typeof db, 'select'> = db
): Promise<{
	plan: Plan;
	source: string;
	purchase?: string;
	workshop?: string;
	/** The end of the learner's own plan: a pass ends here (quota() counts its hours from its start). */
	until?: Date;
}> {
	const now = new Date();
	let id: PlanId = 'free';
	let source = 'free';
	const subs = await q
		.select({
			id: subscription.id,
			plan: subscription.plan,
			org: subscription.organizationId,
			end: subscription.currentPeriodEnd
		})
		.from(subscription)
		.where(
			and(
				// past_due keeps access while Stripe retries; it ends at canceled or unpaid.
				inArray(subscription.status, ['active', 'trialing', 'paid', 'past_due']),
				gt(subscription.currentPeriodEnd, now),
				// A pass bought ahead starts when the one before it ends (billing.ts), so it counts
				// only from then. Otherwise withdrawing the first pass would leave the second running.
				or(
					notInArray(subscription.plan, [...passPlans]),
					...passPlans.map((p) =>
						and(
							eq(subscription.plan, p),
							lte(
								subscription.currentPeriodEnd,
								new Date(now.getTime() + (plans[p].passDays ?? 0) * 86_400_000)
							)
						)
					)
				),
				or(
					// Team rows carry the buyer too: they count only through a seat.
					and(eq(subscription.userId, userId), isNull(subscription.organizationId)),
					// A team plan covers as many members as it has seats, earliest first:
					// fewer seats after renewal must not leave every member on Team.
					sql`${subscription.organizationId} in (
						select m.organization_id from ${member} m where m.user_id = ${userId}
						and (select count(*) from ${member} o where o.organization_id = m.organization_id
							and (o.created_at, o.id) <= (m.created_at, m.id)) <= ${subscription.seats})`
				)
			)
		);
	let purchase: string | undefined;
	let until: Date | undefined;
	for (const s of subs) {
		const next = better(s.plan as PlanId, id);
		if (next !== id) {
			[id, source] = [next, s.org ? 'team' : 'subscription'];
			purchase = s.org ? undefined : s.id;
			until = s.org ? undefined : s.end;
		}
	}
	// userPlans below is the same rule in SQL for lists.
	// Staff Pro is checked on every call, so it ends with the role or the domain. It replaces
	// an own Pro or pass (the same hours, never twice) and leaves Stripe alone; Team stays Team.
	const [u] = await q
		.select({ role: user.role, email: user.email, emailVerified: user.emailVerified })
		.from(user)
		.where(eq(user.id, userId));
	if (u && isStaff(u, STAFF_EMAIL_DOMAINS) && better('pro', id) === 'pro')
		[id, source, purchase, until] = ['pro', 'staff', undefined, undefined];
	const [ws] = await q
		.select({ id: workshop.id })
		.from(workshopMember)
		.innerJoin(workshop, eq(workshop.id, workshopMember.workshopId))
		.where(
			and(
				eq(workshopMember.userId, userId),
				sql`${workshop.startsAt} - interval '1 day' < now()`,
				gt(workshop.endsAt, now),
				isNull(workshop.endedAt)
			)
		)
		.limit(1);
	if (ws && better('workshop', id) === 'workshop')
		return { plan: plans.workshop, source: 'workshop', workshop: ws.id };
	return { plan: plans[id], source, purchase, until };
}

/**
 * planFor for every account at once, for admin lists: a subquery of (user_id, plan) rows
 * for accounts above Free. The same rules as planFor; keep the two in step
 * (e2e/admin-users.e2e.ts compares them).
 */
export function userPlans() {
	const live = (s: string) =>
		sql.raw(
			`${s}.status in ('active', 'trialing', 'paid', 'past_due') and ${s}.current_period_end > now()`
		);
	const staffDomain = STAFF_EMAIL_DOMAINS.length
		? sql`lower(substring(u.email from '.@([^@]*)$')) in (${sql.join(
				STAFF_EMAIL_DOMAINS.map((d) => sql`${d}`),
				sql`, `
			)})`
		: sql`false`;
	const order = sql.raw(`array[${rank.map((r) => `'${r}'`).join(', ')}]`);
	return sql`(select user_id, (array_agg(plan order by array_position(${order}, plan) desc))[1] as plan
		from (
			select s.user_id, s.plan from subscription s
			where s.organization_id is null and ${live('s')}
				and (s.plan not in ('pass', 'week') or s.current_period_end <= now()
					+ (case s.plan when 'week' then ${plans.week.passDays ?? 0}::int else ${plans.pass.passDays ?? 0}::int end) * interval '1 day')
			union all
			select m.user_id, s.plan from (
				select user_id, organization_id,
					row_number() over (partition by organization_id order by created_at, id) as seat
				from member
			) m join subscription s on s.organization_id = m.organization_id and ${live('s')} and m.seat <= s.seats
			union all
			select wm.user_id, 'workshop' from workshop_member wm join workshop w on w.id = wm.workshop_id
			where w.starts_at - interval '1 day' < now() and w.ends_at > now() and w.ended_at is null
			union all
			select u.id, 'pro' from "user" u where u.role = 'admin' or (u.email_verified and ${staffDomain})
		) g group by user_id)`;
}

/** Lab minutes used since the start of the month (UTC), ever with `once`, or since `from`. */
export async function minutesUsed(userId: string, once = false, from?: Date) {
	const since = from
		? sql`${from.toISOString()}::timestamptz`
		: once
			? sql`'-infinity'::timestamptz`
			: sql`date_trunc('month', now(), 'UTC')`;
	const [r] = await db
		.select({
			m: sql<number>`coalesce(sum(extract(epoch from (coalesce(${environment.stoppedAt}, now()) - greatest(${environment.readyAt}, ${since}))) / 60), 0)::int`
		})
		.from(environment)
		.where(
			and(
				eq(environment.userId, userId),
				isNotNull(environment.readyAt),
				sql`coalesce(${environment.stoppedAt}, now()) > ${since}`
			)
		);
	return Math.max(0, r?.m ?? 0);
}

// Hours an admin adds live in `setting` as 'lab_bonus:<user>:<YYYY-MM>' = minutes.
// They count for that month (UTC) only, like the plan's hours.
export const bonusPrefix = (userId: string) => `lab_bonus:${userId}:`;
export const bonusKey = (userId: string, at = new Date()) =>
	bonusPrefix(userId) + at.toISOString().slice(0, 7);

/** Extra lab minutes for this month. */
export async function bonusMinutes(userId: string) {
	const [r] = await db
		.select({ v: setting.value })
		.from(setting)
		.where(eq(setting.key, bonusKey(userId)));
	return Math.max(0, Number.parseInt(r?.v ?? '0', 10) || 0);
}

// Minutes a lab ran past the plan hours it started with: they come from hour packs.
const draw = sql<number>`greatest(0, extract(epoch from (least(coalesce(${environment.stoppedAt}, now()), coalesce(${environment.planUntil}, 'infinity'::timestamptz)) - ${environment.readyAt})) / 60 - ${environment.planLeft})::int`;

/** Lab minutes since `from` that hour packs paid for, not the plan. */
export async function packMinutesSince(userId: string, from: Date) {
	const [r] = await db
		.select({ m: sql<number>`coalesce(sum(${draw}), 0)::int` })
		.from(environment)
		.where(
			and(
				eq(environment.userId, userId),
				isNotNull(environment.planLeft),
				gte(environment.readyAt, from)
			)
		);
	return r?.m ?? 0;
}

/** Hour packs not yet expired, with the minutes left in each. */
export async function packsOf(userId: string, now = new Date()) {
	// A draw counts against the packs valid when it happened: read one validity further back.
	const since = new Date(now.getTime() - 2 * hourPack.days * 86_400_000);
	const packs = await db
		.select({
			id: labPack.id,
			minutes: labPack.minutes,
			boughtAt: labPack.boughtAt,
			expiresAt: labPack.expiresAt
		})
		.from(labPack)
		.where(and(eq(labPack.userId, userId), gt(labPack.expiresAt, since)))
		// packBalance sorts by bought_at, and Stripe's times have whole seconds: id keeps ties in one order.
		.orderBy(labPack.boughtAt, labPack.id);
	// Most learners hold no pack: skip the labs query (GET /api/env polls this).
	if (!packs.some((p) => p.expiresAt > now)) return [];
	const first = new Date(Math.min(...packs.map((p) => +p.boughtAt)));
	const draws = await db
		.select({ at: environment.readyAt, minutes: draw })
		.from(environment)
		.where(
			and(
				eq(environment.userId, userId),
				isNotNull(environment.planLeft),
				gte(environment.readyAt, first),
				sql`${draw} > 0`
			)
		);
	const used = draws.flatMap((d) => (d.at ? [{ at: d.at, minutes: d.minutes }] : []));
	return packBalance(packs, used).filter((p) => p.expiresAt > now);
}

/** Hour packs bought this calendar month (UTC), for the purchase cap. */
export async function packsBoughtThisMonth(userId: string, q: Pick<typeof db, 'select'> = db) {
	const [r] = await q
		.select({ n: sql<number>`count(*)::int` })
		.from(labPack)
		.where(
			and(
				eq(labPack.userId, userId),
				notLike(labPack.id, 'referral:%'),
				sql`${labPack.boughtAt} >= date_trunc('month', now(), 'UTC')`
			)
		);
	return r?.n ?? 0;
}

/**
 * The plan and its lab minutes: the plan with this month's admin bonus
 * (`planTotal`), then hour packs. `total - used` is what is left.
 */
export async function quota(userId: string) {
	const [{ plan, source, workshop, until }, bonus, packList] = await Promise.all([
		planFor(userId),
		bonusMinutes(userId),
		packsOf(userId)
	]);
	// Plan minutes only: minutes a pack paid for are charged to the pack, not twice.
	// A Week Pass brings its own hours: minutes before its start, on Free or an earlier pass, do not count.
	const from = hoursFrom(plan, until);
	const [all, fromPacks] = await Promise.all([
		minutesUsed(userId, plan.once, plan.perPass && until ? from : undefined),
		packMinutesSince(userId, from)
	]);
	const used = Math.max(0, all - fromPacks);
	const planTotal = plan.hours * 60 + bonus;
	const packs = packList.reduce((s, p) => s + p.left, 0);
	return {
		plan,
		source,
		workshop,
		until: plan.perPass ? until : undefined,
		used,
		bonus,
		planTotal,
		packs,
		packList: packList.filter((p) => p.left > 0),
		total: Math.max(used, planTotal) + packs
	};
}

export async function activeEnv(userId: string) {
	const [e] = await db
		.select()
		.from(environment)
		.where(and(eq(environment.userId, userId), inArray(environment.state, [...ACTIVE])))
		.orderBy(desc(environment.requestedAt))
		.limit(1);
	return e ?? null;
}

/**
 * The VM's agent pinged in the last 45 s (it pings every 20 s). The learner is root: a
 * reboot or a shutdown silences it, and the terminal alone does not say which.
 */
export async function vmAnswers(vmId: string) {
	const [r] = await db
		.select({ ok: sql<boolean>`${vm.lastSeenAt} > now() - interval '45 seconds'` })
		.from(vm)
		.where(eq(vm.id, vmId));
	return r?.ok ?? true;
}

export async function lastEnv(userId: string) {
	const [e] = await db
		.select()
		.from(environment)
		.where(eq(environment.userId, userId))
		.orderBy(desc(environment.requestedAt))
		.limit(1);
	return e ?? null;
}

/** How many start requests wait ahead of this one (0 when a VM is free). */
export async function queuePosition(requestedAt: Date) {
	const [r] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(environment)
		.where(and(eq(environment.state, 'requested'), lt(environment.requestedAt, requestedAt)));
	return r?.n ?? 0;
}

/** Why the orchestrator stopped a lab on its own (expire): shown, not reported as a failure. */
const STOPS = ['idle', 'session limit', 'account suspended', 'vm lost', 'vm off'];

/** The learner's lab and hours, for /api/env (which adds the terminal) and the app's header. */
export async function labStatus(userId: string): Promise<EnvStatus> {
	const [env, { plan, until, used, total }] = await Promise.all([
		activeEnv(userId),
		quota(userId)
	]);
	const last = env ?? (await lastEnv(userId));
	// Waiting long means every VM is taken: tell the learner where they stand.
	const queue =
		env?.state === 'requested' && Date.now() - env.requestedAt.getTime() > 10_000
			? (await queuePosition(env.requestedAt)) + 1
			: 0;
	return {
		env: env && {
			id: env.id,
			state: env.state,
			size: env.size,
			expiresAt: env.expiresAt.toISOString(),
			requestedAt: env.requestedAt.toISOString(),
			readyAt: env.readyAt?.toISOString() ?? null,
			idleMinutes: env.idleMinutes,
			lastActivityAt: env.lastActivityAt.toISOString(),
			// The restore failed: this lab started empty and its work is not saved.
			unsaved: !env.persist,
			queue,
			responding: env.state !== 'ready' || !env.vmId || (await vmAnswers(env.vmId))
		},
		// A lab that never got ready failed, whether it ended as failed or went through stopping.
		lastError:
			!env &&
			last?.error &&
			!STOPS.includes(last.error) &&
			(last.state === 'failed' || !last.readyAt)
				? last.error
				: null,
		stopReason:
			!env && last?.state === 'stopped' && STOPS.includes(last.error ?? '')
				? last.error
				: null,
		saved: !env && last ? last.persist : true,
		terminal: null,
		plan: {
			id: plan.id,
			name: plan.name,
			minutesTotal: total,
			minutesUsed: used,
			sizes: plan.sizes,
			once: !!plan.once,
			until: until?.toISOString() ?? null,
			packs: mayBuyPacks(plan.id)
		},
		now: Date.now()
	};
}

export class LabError extends Error {}

/** Hour packs are for plans that have them. While the Week Pass is for sale, Free buys that instead. */
export const mayBuyPacks = (plan: PlanId) =>
	hourPack.plans.includes(plan) && !(plan === 'free' && weekForSale());

/** What the paywalls offer this learner (offers() in marketing.ts). */
export const wallOffers = async (userId: string, plan: PlanId) =>
	offers(plan, plan === 'free' && weekForSale() && (await weekRefunded(userId)));

/**
 * An earlier Week Pass of the account ended by a full refund or a dispute: no new one. A withdrawal
 * also marks the row refunded, but it is the learner's right and refunds only the unused share.
 */
export async function weekRefunded(userId: string) {
	const [r] = await db
		.select({ id: subscription.id })
		.from(subscription)
		.where(
			and(
				eq(subscription.userId, userId),
				eq(subscription.plan, 'week'),
				eq(subscription.status, 'refunded'),
				sql`not exists (select 1 from event where name = 'withdraw' and props->>'purchase' = ${subscription.id})`
			)
		)
		.limit(1);
	return !!r;
}

/** A paid pass of this plan that starts when the one ending at `end` ends (billing.ts queues it). */
async function passAfter(userId: string, plan: PlanId, end: Date) {
	const [r] = await db
		.select({ id: subscription.id })
		.from(subscription)
		.where(
			and(
				eq(subscription.userId, userId),
				eq(subscription.plan, plan),
				eq(subscription.status, 'paid'),
				gt(subscription.currentPeriodEnd, end)
			)
		)
		.limit(1);
	return !!r;
}

/** An admin's quarantine holds the account until its machine is deleted. */
export async function onHold(userId: string) {
	const held = await db.execute(sql`SELECT 1 FROM vm v JOIN environment e ON e.id = v.env_id
		WHERE e.user_id = ${userId} AND v.quarantine_until IS NOT NULL AND v.state NOT IN ('deleting','deleted')`);
	return held.length > 0;
}

// Time before ready_at costs no minutes, and a saved lab that breaks the cluster holds a VM
// for up to 12 minutes on every start. Past the caps, only a fresh start after a failed one
// goes ahead: it deletes the saved lab, the one input that keeps a VM from getting ready.
const UNREADY_PER_HOUR = 20;
const UNREADY_PER_DAY = 60;

/**
 * Minutes this user held a lab VM before it got ready, in the last hour and day, and whether
 * the last lab with a VM failed: never ready, and an error or 5 minutes on its VM. Quick
 * cancels do not count as failed, so start-and-cancel loops stay capped.
 */
async function unreadyMinutes(userId: string) {
	// A day back also uses the started_at index: no start stays unready that long.
	const [r] = await db.execute(sql`WITH a AS (
			SELECT a.started_at, e.ready_at, e.error,
				least(coalesce(a.ended_at, now()), coalesce(e.ready_at, 'infinity')) AS u
			FROM vm_assignment a LEFT JOIN environment e ON e.id = a.environment_id
			WHERE a.user_id = ${userId} AND a.started_at > now() - interval '1 day')
		SELECT
			(coalesce(sum(greatest(0, extract(epoch FROM u - greatest(started_at, now() - interval '1 hour')))), 0) / 60)::int AS hour,
			(coalesce(sum(greatest(0, extract(epoch FROM u - started_at))), 0) / 60)::int AS day,
			coalesce((SELECT ready_at IS NULL AND (error IS NOT NULL OR u - started_at >= interval '5 minutes')
				FROM a ORDER BY started_at DESC LIMIT 1), false) AS failed
		FROM a`);
	return { hour: Number(r?.hour ?? 0), day: Number(r?.day ?? 0), failed: r?.failed === true };
}

/** fresh deletes the saved lab first, once the plan allows the start. */
const STARTS_PER_HOUR = 20;

export async function startEnv(userId: string, size: Size = 'small', fresh = false) {
	const existing = await activeEnv(userId);
	if (existing) return existing;
	// Stopping before ready costs no minutes, but each start takes a warm VM that then
	// needs a rebuild: a loop of starts would keep the pool empty for everyone.
	const [{ n }] = await db
		.select({ n: count() })
		.from(environment)
		.where(
			and(
				eq(environment.userId, userId),
				gt(environment.requestedAt, sql`now() - interval '1 hour'`)
			)
		);
	if (n >= STARTS_PER_HOUR)
		throw new LabError(
			`You started ${STARTS_PER_HOUR} labs in the last hour. Wait a few minutes, then start again.`
		);
	const u = await unreadyMinutes(userId);
	const spent =
		u.hour >= UNREADY_PER_HOUR
			? `${u.hour} minutes in the last hour`
			: u.day >= UNREADY_PER_DAY
				? `${u.day} minutes in the last 24 hours`
				: '';
	if (spent && !(fresh && u.failed))
		throw new LabError(
			`Your lab starts took ${spent}. Try again later${u.failed ? ', or choose Start fresh to start without your saved lab' : ''}.`
		);
	const [paused] = await db
		.select({ v: setting.value })
		.from(setting)
		.where(eq(setting.key, 'labs_paused'));
	if (paused?.v === 'true') throw new LabError('New labs are paused. Try again later.');
	if (await onHold(userId))
		throw new LabError(
			'Your account is on hold. Write to support@kubelab.ch to start labs again.'
		);
	await settleReferrals(userId);
	const { plan, workshop, until, used, planTotal, packs } = await quota(userId);
	if (!plan.sizes.includes(size)) throw new LabError(`The ${size} size needs a paid plan.`);
	const now = new Date();
	let planLeft = Math.max(0, planTotal - used);
	// Minutes after the month ends come from the next month's plan, not from packs.
	let planUntil: Date | null = plan.once
		? null
		: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
	if (plan.perPass && until) {
		// A pass's hours end with the pass. A Week Pass queued behind it counts the minutes after
		// its end from its own hours (quota()); without one they come from packs, or the lab stops.
		planUntil = until;
		if (!(await passAfter(userId, plan.id, until))) {
			planLeft = Math.min(
				planLeft,
				Math.max(0, Math.floor((until.getTime() - now.getTime()) / 60_000))
			);
			planUntil = null;
		}
	}
	const left = planLeft + packs;
	if (left < 1) {
		// The learn page shows this wall from /api/env (lib/paywall.ts); this is a stale page.
		if (plan.once || hourPack.plans.includes(plan.id)) await paywall(userId, 'hours_out');
		throw new LabError(
			plan.once
				? weekForSale() && !(await weekRefunded(userId))
					? `You used your ${plan.hours} free lab hours. Your progress and saved lab stay. A ${plans.week.name} gives you ${plans.week.hours} lab hours and every course for ${plans.week.passDays} days, paid once.`
					: mayBuyPacks(plan.id)
						? `You used your free lab hours. Upgrade to Pro, or add ${hourPack.hours} hours or invite a friend under Settings → Billing.`
						: 'You used your free lab hours. Upgrade to Pro, or invite a friend under Settings → Billing.'
				: plan.perPass && until
					? `You used the ${planTotal / 60} lab hours of your ${plan.name}. It ends on ${until.toLocaleDateString('en-CH', { day: 'numeric', month: 'long', timeZone: 'Europe/Zurich' })}. Add ${hourPack.hours} hours under Billing.`
					: `You used your ${planTotal / 60} lab hours this month.${hourPack.plans.includes(plan.id) ? ` Add ${hourPack.hours} hours under Billing, or wait for the 1st.` : ''}`
		);
	}
	const minutes = Math.min(plan.sessionMinutes, left);
	if (fresh) await discardLab(userId);
	try {
		const [e] = await db
			.insert(environment)
			.values({
				userId,
				size,
				persist: plan.persist,
				idleMinutes: plan.idleMinutes,
				// The workshop that grants the lab: its trainer may stop it (teach console).
				workshopId: workshop,
				expiresAt: new Date(now.getTime() + minutes * 60_000),
				planLeft,
				planUntil
			})
			.returning();
		return e;
	} catch {
		// The partial unique index: another request won the race.
		const e = await activeEnv(userId);
		if (e) return e;
		throw new LabError('Could not start an environment.');
	}
}

/** Deletes the saved cluster so the next lab starts fresh. The gateway refuses while a lab runs. */
export async function discardLab(userId: string) {
	const r = await fetch(`${LAB_GATEWAY_API}/internal/discard`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${LAB_INTERNAL_TOKEN}`,
			'content-type': 'application/json'
		},
		body: JSON.stringify({ user_id: userId }),
		signal: AbortSignal.timeout(30_000)
	});
	if (!r.ok)
		throw new LabError(
			r.status === 409
				? 'Stop your lab before you start fresh.'
				: `Could not delete the saved lab (${r.status}).`
		);
}

export async function keepAlive(userId: string) {
	await db
		.update(environment)
		.set({ lastActivityAt: new Date() })
		.where(and(eq(environment.userId, userId), eq(environment.state, 'ready')));
}

/** With `workshopId`, only a lab that workshop granted. With null, only the learner's own lab. */
export async function stopEnv(userId: string, workshopId?: string | null) {
	await db
		.update(environment)
		// Billing ends here, not after the archive (orchestrator release keeps this time).
		.set({ state: 'stopping', stoppedAt: new Date(), updatedAt: new Date() })
		.where(
			and(
				eq(environment.userId, userId),
				inArray(environment.state, ['requested', 'provisioning', 'ready']),
				workshopId === null
					? isNull(environment.workshopId)
					: workshopId
						? eq(environment.workshopId, workshopId)
						: undefined
			)
		);
}

export type ExecResult = { exit_code: number; stdout: string; stderr: string; truncated: boolean };

/** kind labels the gateway's script metrics. */
export async function exec(
	envId: string,
	script: string,
	timeout = 60,
	kind?: 'setup' | 'check'
): Promise<ExecResult> {
	const r = await fetch(`${LAB_GATEWAY_API}/internal/exec`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${LAB_INTERNAL_TOKEN}`,
			'content-type': 'application/json'
		},
		body: JSON.stringify({ env_id: envId, script, timeout, kind }),
		signal: AbortSignal.timeout((timeout + 30) * 1000)
	});
	if (!r.ok)
		throw new LabError(
			r.status === 409
				? 'Your environment is not ready.'
				: `The environment did not answer (${r.status}).`
		);
	return r.json();
}
