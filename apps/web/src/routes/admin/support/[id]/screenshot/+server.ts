import { error } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { supportScreenshotJpeg } from '#lib/server/admin-read.ts';
import { jpegResponse } from '#lib/server/support.ts';

// Admins only. hooks.server.ts guards every /admin path too.
export const GET = async ({ locals, params }) => {
	requireAdmin(locals);
	const jpeg = await supportScreenshotJpeg(params.id);
	if (!jpeg) error(404, 'No screenshot.');
	return jpegResponse(jpeg);
};
