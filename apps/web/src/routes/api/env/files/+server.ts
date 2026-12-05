// The lab file editor: list, read and write files in the learner's own VM.
// The gateway checks the environment belongs to this user.
import { error, json } from '@sveltejs/kit';
import { LAB_GATEWAY_API, LAB_INTERNAL_TOKEN } from '$app/env/private';
import { limit, requireUser } from '#lib/server/api.ts';
import { activeEnv } from '#lib/server/lab.ts';

async function forward(event: Parameters<typeof GET>[0], body: Record<string, unknown>) {
	const u = requireUser(event);
	// Same rule as the terminal: an impersonating admin does not touch the learner's files.
	if (event.locals.session?.impersonatedBy) error(403, 'Not while impersonating.');
	limit(u.id, 'env-files', 120);
	const env = await activeEnv(u.id);
	if (env?.state !== 'ready') error(409, 'Your lab is not running.');
	const path = body.path;
	if (typeof path !== 'string' || !path || path.length > 4096) error(400, 'Bad path.');
	const r = await fetch(`${LAB_GATEWAY_API}/internal/fs`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${LAB_INTERNAL_TOKEN}`,
			'content-type': 'application/json'
		},
		body: JSON.stringify({ ...body, env_id: env.id, user_id: u.id }),
		signal: AbortSignal.timeout(40_000)
	}).catch(() => null);
	if (!r) error(502, 'Your lab did not answer.');
	const data = await r.json().catch(() => null);
	if (!data)
		error(
			r.status === 429 ? 429 : 502,
			r.status === 429 ? 'Too many requests. Wait a minute.' : 'Your lab did not answer.'
		);
	// The error text comes from the learner's own VM: shown as text, never as HTML.
	return json({ ...data, message: data.error || undefined }, { status: r.status });
}

export const GET = (event) => {
	const op = event.url.searchParams.get('op');
	if (op !== 'list' && op !== 'read') error(400, 'Bad operation.');
	return forward(event, { op, path: event.url.searchParams.get('path') });
};

const MAX_FILE = 1 << 20; // proto.MaxFile

// The body is the raw file text, so 1 MB stays 1 MB (BODY_SIZE_LIMIT is 1100K
// in the Dockerfile for this). Base64 to the gateway: JSON escaping could
// grow it sixfold.
export const PUT = async (event) => {
	const q = event.url.searchParams;
	if (Number(event.request.headers.get('content-length') ?? 0) > MAX_FILE)
		error(413, 'The file is larger than 1 MB.');
	const body = await event.request.arrayBuffer().catch(() => null);
	if (!body) error(400, 'Bad request.');
	if (body.byteLength > MAX_FILE) error(413, 'The file is larger than 1 MB.');
	return forward(event, {
		op: 'write',
		path: q.get('path'),
		content: Buffer.from(body).toString('base64'),
		version: q.get('version') ?? '',
		force: q.get('force') === '1'
	});
};
