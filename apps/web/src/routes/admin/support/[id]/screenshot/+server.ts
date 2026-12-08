import { error } from '@sveltejs/kit';
import { supportScreenshotJpeg } from '#lib/server/admin-read.ts';

// Admins only: hooks.server.ts guards every /admin path, also this one.
export const GET = async ({ params }) => {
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
