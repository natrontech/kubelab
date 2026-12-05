import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { certificate } from '#lib/server/db/schema.ts';
import { courseById } from '#lib/server/catalog.ts';
import { badgeSvg } from '#lib/badge.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Public, like the certificate page. No name on the badge: a README shows it to everyone.
export const GET = async ({ params }) => {
	if (!UUID.test(params.id)) error(404, 'No certificate with this ID.');
	const [c] = await db
		.select({ courseId: certificate.courseId, revokedAt: certificate.revokedAt })
		.from(certificate)
		.where(eq(certificate.id, params.id));
	if (!c) error(404, 'No certificate with this ID.');
	return new Response(badgeSvg(courseById(c.courseId)?.title ?? c.courseId, !!c.revokedAt), {
		headers: {
			'content-type': 'image/svg+xml; charset=utf-8',
			// An hour: a revoked certificate's badge turns grey within it.
			'cache-control': 'public, max-age=3600',
			'content-security-policy': "default-src 'none'"
		}
	});
};
