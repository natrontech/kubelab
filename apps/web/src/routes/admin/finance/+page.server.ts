import { requireAdmin } from '#lib/server/admin.ts';
import { MONTHS, customers, stripeMoney } from '#lib/server/finance.ts';
import { monthOf, monthStart } from '#lib/finance.ts';

// Aggregates only: no names, emails or customer ids reach this page.
export const load = async ({ locals }) => {
	requireAdmin(locals);
	const [money, c] = await Promise.all([stripeMoney(), customers()]);
	const now = Date.now();
	const ledger = new Map(money.ok ? money.data.months : []);
	const count = (k: string, month: string, plan?: string, seats = false) =>
		c.rows
			.filter((r) => r.k === k && r.month === month && (!plan || r.plan === plan))
			.reduce((a, r) => a + (seats ? r.seats : r.n), 0);
	const months = Array.from({ length: MONTHS }, (_, i) => monthOf(monthStart(now, i))).map(
		(month) => ({
			month,
			money: ledger.get(month) ?? null,
			newPro: count('new', month, 'pro'),
			newTeams: count('new', month, 'team'),
			newSeats: count('new', month, 'team', true),
			passes: count('new', month, 'pass'),
			packs: count('packs', month),
			churned: count('churned', month),
			learners: count('learners', month)
		})
	);
	// Newest first, down to the first month that has anything in it.
	const last = months.findLastIndex(
		(m) => m.money || m.newPro || m.newTeams || m.passes || m.packs || m.churned || m.learners
	);
	const plan = (p: string) => c.now.find((r) => r.plan === p);
	return {
		stripe: money.ok
			? { ok: true as const, at: money.at, currency: money.data.currency.toUpperCase() }
			: { ok: false as const, reason: money.reason },
		mrr: money.ok ? money.data.mrr : null,
		active: {
			pro: plan('pro')?.n ?? 0,
			teams: plan('team')?.n ?? 0,
			seats: plan('team')?.seats ?? 0,
			passes: plan('pass')?.n ?? 0
		},
		months: months.slice(0, last + 1)
	};
};
