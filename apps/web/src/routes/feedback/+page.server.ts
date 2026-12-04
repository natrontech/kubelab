import { error } from '@sveltejs/kit';
import { FEEDBACK_DIR } from '$app/env/private';
import { listNotes } from '#lib/server/feedback.ts';

export const load = async () => {
	if (!FEEDBACK_DIR) error(404, 'Not found');
	return { notes: await listNotes(FEEDBACK_DIR) };
};
