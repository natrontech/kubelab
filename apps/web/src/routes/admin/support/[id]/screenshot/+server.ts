import { error } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { supportScreenshotJpeg } from '#lib/server/admin-read.ts';

// Admins only. hooks.server.ts guards every /admin path too.
export const GET = async ({ locals, params }) => {
	requireAdmin(locals);
	const jpeg = await supportScreenshotJpeg(params.id);
	if (!jpeg) error(404, 'No screenshot.');
	return new Response(new Uint8Array(jpeg), {
		headers: {
			'content-type': 'image/jpeg',
			'content-disposition': 'inline; filename="screenshot.jpg"',
			'cache-control': 'private, no-store',
			'content-security-policy': "default-src 'none'; sandbox",
			'x-content-type-options': 'nosniff'
		}
	});
};
