import { dev } from '$app/env';
import { error, json } from '@sveltejs/kit';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FEEDBACK_DIR } from '$app/env/private';
import { TYPES } from '#lib/server/feedback.ts';

const clean = (s: unknown, n: number) =>
	String(s ?? '')
		.replace(/\r/g, '')
		.slice(0, n);

export const POST = async ({ request, locals }) => {
	// Demo mode on a laptop only: notes carry the author's email.
	if (!FEEDBACK_DIR || !dev) error(404, 'Feedback is off.');
	const b = await request.json();
	const note = clean(b.note, 5000).trim();
	if (!note) error(400, 'Empty note.');
	const type = TYPES.includes(b.type) ? b.type : 'note';
	const now = new Date();
	const slug =
		note
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.slice(0, 40)
			.replace(/^-|-$/g, '') || 'note';
	const name = `${now.toISOString().slice(0, 19).replace(/:/g, '')}-${slug}.md`;
	const body = `---
status: new
type: ${type}
created: ${now.toISOString()}
page: ${JSON.stringify(clean(b.url, 500))}
element: ${JSON.stringify(clean(b.target?.selector, 500))}
element_text: ${JSON.stringify(clean(b.target?.text, 200))}
viewport: ${JSON.stringify(clean(b.viewport, 20))}
user: ${JSON.stringify(locals.user?.email ?? 'anonymous')}
---

${note}
`;
	await mkdir(FEEDBACK_DIR, { recursive: true });
	await writeFile(join(FEEDBACK_DIR, name), body, { flag: 'wx' });
	return json({ ok: true, file: name });
};
