import { requireAdmin } from '#lib/server/admin.ts';
import { cached } from '#lib/server/cache.ts';
import { MONTHS, customers, hetzner, labVms, planUsage, stripeMoney } from '#lib/server/finance.ts';
import {
	billedHours,
	cents,
	convert,
	micros,
	monthOf,
	monthStart,
	serverCents
} from '#lib/finance.ts';
import { plans } from '#lib/plans.ts';

const DAY = 86_400_000;
const DB_TTL = 5 * 60_000;
/** The orchestrator deletes VM rows 90 days after the VM: older months lack some. */
const VM_DAYS = 90;

// Aggregates only: no names, emails or customer ids reach this page.
export const load = async ({ locals }) => {
	requireAdmin(locals);
	const now = Date.now();
	const since = monthStart(now, MONTHS - 1);
	const [money, c, h, vms, usage] = await Promise.all([
		stripeMoney(),
		customers(),
		hetzner(),
		// Lab costs change slowly: the two slow queries run at most every 5 minutes.
		cached('finance:vms', DB_TTL, () => labVms(Math.min(since, now - 30 * DAY))),
		cached('finance:usage', DB_TTL, planUsage)
	]);
	const ledger = new Map(money.ok ? money.data.months : []);
	const count = (k: string, month: string, plan?: string, seats = false) =>
		c.rows
			.filter((r) => r.k === k && r.month === month && (!plan || r.plan === plan))
			.reduce((a, r) => a + (seats ? r.seats : r.n), 0);

	// Learner VM cost in Rappen for hours starting in [a, b), or null without a price.
	const unpriced = new Set<string>();
	const labCost = (a: number, b: number) => {
		const hours: Record<string, number> = {};
		for (const v of vms)
			hours[v.size] = (hours[v.size] ?? 0) + billedHours(v.created, v.ended, a, b);
		let total = 0;
		let missing = false;
		for (const [size, n] of Object.entries(hours)) {
			const p = h.ok ? h.data.sizes[size] : undefined;
			if (n && !p) {
				missing = true;
				unpriced.add(size);
			}
			// Rounded to cents once per size and month.
			if (p) total += cents(n * micros(p.hourly));
		}
		return {
			hours: Object.values(hours).reduce((x, y) => x + y, 0),
			cost: h.ok && !missing ? convert(total, h.data.rate) : null
		};
	};

	const months = Array.from({ length: MONTHS }, (_, i) => monthStart(now, i)).map((start) => {
		const month = monthOf(start);
		const m = ledger.get(month) ?? null;
		const lab = labCost(start, monthStart(start, -1));
		const vmKnown = start >= now - VM_DAYS * DAY;
		const servers = h.ok
			? convert(
					h.data.servers.reduce((a, s) => a + serverCents(s, start, now), 0),
					h.data.rate
				)
			: null;
		const costs = vmKnown && lab.cost !== null && servers !== null ? lab.cost + servers : null;
		const learners = count('learners', month);
		const revenue = m ? m.gross - m.refunds - m.tax : 0;
		return {
			month,
			money: m,
			newPro: count('new', month, 'pro'),
			newTeams: count('new', month, 'team'),
			newSeats: count('new', month, 'team', true),
			passes: count('new', month, 'pass'),
			weeks: count('new', month, 'week'),
			packs: count('packs', month),
			churned: count('churned', month),
			learners,
			labHours: vmKnown ? lab.hours : null,
			lab: vmKnown ? lab.cost : null,
			servers,
			costs,
			profit: m && costs !== null ? m.net - costs : null,
			margin: m && costs !== null && revenue > 0 ? (m.net - costs) / revenue : null,
			perLearner: costs !== null && learners ? Math.round(costs / learners) : null
		};
	});
	// Newest first, down to the first month that has anything in it.
	const last = months.findLastIndex(
		(m) =>
			m.money ||
			m.newPro ||
			m.newTeams ||
			m.passes ||
			m.weeks ||
			m.packs ||
			m.churned ||
			m.learners ||
			m.labHours
	);
	const plan = (p: string) => c.now.find((r) => r.plan === p);
	const active = {
		pro: plan('pro')?.n ?? 0,
		teams: plan('team')?.n ?? 0,
		seats: plan('team')?.seats ?? 0,
		passes: plan('pass')?.n ?? 0,
		weeks: plan('week')?.n ?? 0
	};

	// Per plan, last 30 days: VM cost split by each plan's share of lab hours. Revenue
	// a month after fees, tax and refunds, at the share of net in the months above.
	const lab30 = labCost(now - 30 * DAY, Infinity);
	const used = usage.reduce((a, u) => a + u.hours, 0);
	const shown = months.flatMap((m) => (m.money ? [m.money] : []));
	const paid = shown.reduce((a, m) => a + m.gross, 0);
	const netShare = paid > 0 ? shown.reduce((a, m) => a + m.net, 0) / paid : null;
	const mrr = money.ok ? money.data.mrr : null;
	const priceOf = (p: 'pass' | 'week') =>
		money.ok ? money.data.prices[plans[p].stripe?.once ?? ''] : undefined;
	const monthly = (p: string): number | null => {
		if (p === 'free') return 0;
		if (netShare === null) return null;
		if (p === 'pro' || p === 'team') return mrr ? Math.round((mrr[p] ?? 0) * netShare) : null;
		// A pass runs passDays: its price spread over them.
		if (p === 'pass' || p === 'week') {
			const price = priceOf(p);
			const running = p === 'pass' ? active.passes : active.weeks;
			return price
				? Math.round(((running * price * 30) / (plans[p].passDays ?? 1)) * netShare)
				: null;
		}
		return null; // Workshops are invoiced by hand.
	};
	const perPlan = ['free', 'pro', 'team', 'pass', 'week', 'workshop'].map((p) => {
		const u = usage.find((x) => x.plan === p);
		const cost =
			lab30.cost !== null && used > 0
				? Math.round((lab30.cost * (u?.hours ?? 0)) / used)
				: null;
		const revenue = monthly(p);
		return {
			plan: plans[p as keyof typeof plans].name,
			learners: u?.learners ?? 0,
			hours: u?.hours ?? 0,
			cost,
			perLearner: cost !== null && u?.learners ? Math.round(cost / u.learners) : null,
			revenue,
			margin: revenue !== null && cost !== null ? revenue - cost : null
		};
	});

	return {
		stripe: money.ok
			? { ok: true as const, at: money.at, currency: money.data.currency.toUpperCase() }
			: { ok: false as const, reason: money.reason },
		hetzner: h.ok
			? {
					ok: true as const,
					at: h.at,
					rate: h.data.rate,
					rateDay: h.data.rateDay,
					servers: h.data.servers.length,
					unpriced: [...unpriced]
				}
			: { ok: false as const, reason: h.reason },
		mrr,
		active,
		months: months.slice(0, last + 1),
		vmDays: VM_DAYS,
		perPlan,
		lab30: lab30.cost,
		hasUsage: used > 0
	};
};
