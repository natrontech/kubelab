import { and, eq, gt, inArray } from 'drizzle-orm';
import { requireUser } from '#lib/server/api.ts';
import { billingJson, ownedOrg, portal } from '#lib/server/billing.ts';
import { db } from '#lib/server/db/index.ts';
import { subscription } from '#lib/server/db/schema.ts';

/** { seats?: true } → { url }. With seats, the portal opens on the team subscription. */
export const POST = async (event) => {
	const u = requireUser(event);
	const b = await event.request.json().catch(() => ({}));
	return billingJson(async () => {
		let sub: string | undefined;
		if (b?.seats) {
			const org = await ownedOrg(u.id);
			const [s] = org
				? await db
						.select({ id: subscription.id })
						.from(subscription)
						.where(
							and(
								eq(subscription.organizationId, org),
								inArray(subscription.status, ['active', 'trialing', 'past_due']),
								gt(subscription.currentPeriodEnd, new Date())
							)
						)
						.limit(1)
				: [];
			sub = s?.id;
		}
		return { url: await portal(u.id, sub) };
	});
};
