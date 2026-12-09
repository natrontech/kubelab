import { error } from '@sveltejs/kit';
import { limit } from '#lib/server/api.ts';
import { jpegResponse, learner, ownScreenshot } from '#lib/server/support.ts';

// The learner's own screenshot, from their thread or the link in their data export.
export const GET = async (event) => {
	const u = learner(event);
	limit(u.id, 'support-read', 60);
	const jpeg = await ownScreenshot(u.id, event.params.id);
	if (!jpeg) error(404, 'No screenshot.');
	return jpegResponse(jpeg);
};
