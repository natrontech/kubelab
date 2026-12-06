import { dev } from '$app/env';
import { error } from '@sveltejs/kit';
import { FEEDBACK_DIR } from '$app/env/private';
import { listNotes } from '#lib/server/feedback.ts';

export const load = async () => {
	// Demo mode on a laptop only: notes carry the author's email.
	if (!FEEDBACK_DIR || !dev) error(404, 'Not found');
	return { notes: await listNotes(FEEDBACK_DIR) };
};
