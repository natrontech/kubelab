import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { invitation, organization } from '#lib/server/db/schema.ts';

export const load = async ({ params, locals }) => {
	const [i] = await db
		.select({
			email: invitation.email,
			status: invitation.status,
			expiresAt: invitation.expiresAt,
			team: organization.name
		})
		.from(invitation)
		.innerJoin(organization, eq(organization.id, invitation.organizationId))
		.where(eq(invitation.id, params.id));
	const open = !!i && i.status === 'pending' && i.expiresAt > new Date();
	return {
		team: i?.team ?? null,
		state: !open
			? 'gone'
			: i.email.toLowerCase() === locals.user!.email.toLowerCase()
				? 'ok'
				: 'other',
		// Only shown to someone who holds the link that went to this address.
		invited: open ? i.email : null
	};
};

export const actions = {
	default: async ({ params, request }) => {
		try {
			await auth.api.acceptInvitation({
				body: { invitationId: params.id },
				headers: request.headers
			});
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			return fail(400, { error: 'The invite could not be accepted. Ask for a new one.' });
		}
		redirect(303, '/app');
	}
};
