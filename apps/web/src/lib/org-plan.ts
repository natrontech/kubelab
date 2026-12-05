import { plans, type PlanId } from '#lib/plans.ts';

/** "Team", "Team, payment failed" or "No plan (canceled)" for an org's newest subscription. */
export function planLabel(o: { plan: string | null; status: string | null; live: boolean }) {
	if (!o.plan) return 'No plan';
	const name = plans[o.plan as PlanId]?.name ?? o.plan;
	if (!o.live) return `No plan (${name} ${o.status?.replace('_', ' ') ?? 'ended'})`;
	return o.status === 'past_due' ? `${name}, payment failed` : name;
}

export const created = (ms: number) =>
	new Date(ms).toLocaleDateString('en-GB', { dateStyle: 'medium' });
