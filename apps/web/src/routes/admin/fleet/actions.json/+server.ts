import { error, json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import {
	dismissFlag,
	endQuarantine,
	quarantine,
	stopLab,
	suspend
} from '#lib/server/moderation.ts';

// The fleet's actions for scripts and the Operator agent (ADR 0019):
//   {"action": "stop" | "suspend", "user": "<user id>"}
//   {"action": "quarantine", "env": "<lab id>", "hours"?: 1..168}
//   {"action": "end_quarantine", "vm": "<machine id>"}
//   {"action": "dismiss_flag", "flag": "<flag id>"}
// Each needs "confirm": true, the API's confirm step; without it nothing happens.
const ASK: Record<string, string> = {
	stop: 'stops the lab of "user"; its work is saved',
	suspend: 'suspends "user": signs it out, stops its lab and its subscription renewals',
	quarantine:
		'stops the lab "env", cuts its machine off the internet and deletes it after "hours" (24)',
	end_quarantine: 'deletes the quarantined machine "vm" now',
	dismiss_flag: 'dismisses the flag "flag" for the rest of its lab'
};

export const POST = async ({ locals, request }) => {
	const admin = requireAdmin(locals);
	// JSON only: a cross-site form post cannot send this type without CORS.
	if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
		error(415, 'Send application/json.');
	const b = await request.json().catch(() => null);
	const action = typeof b?.action === 'string' ? b.action : '';
	if (!ASK[action]) error(400, `"action" is one of ${Object.keys(ASK).join(', ')}.`);
	if (b.confirm !== true)
		return json(
			{ confirm: `Send again with "confirm": true. This ${ASK[action]}.` },
			{ status: 409 }
		);
	const str = (k: string) => (typeof b[k] === 'string' ? b[k].slice(0, 100) : '');
	const r =
		action === 'stop'
			? await stopLab(admin, str('user'))
			: action === 'suspend'
				? await suspend(admin, str('user'), request.headers)
				: action === 'quarantine'
					? await quarantine(admin, str('env'), b.hours ?? undefined)
					: action === 'end_quarantine'
						? await endQuarantine(admin, str('vm'))
						: await dismissFlag(admin, str('flag'));
	return 'error' in r ? json({ error: r.error }, { status: r.status }) : json(r);
};
