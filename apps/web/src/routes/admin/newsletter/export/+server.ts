import { requireAdmin } from '#lib/server/admin.ts';
import { confirmed } from '#lib/server/newsletter.ts';
import { audit } from '#lib/server/events.ts';

// Confirmed addresses only. A leading = + - @ would start a formula in a spreadsheet.
export const GET = async ({ locals }) => {
	const admin = requireAdmin(locals);
	const cell = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
	const rows = (await confirmed()).map((s) => `${cell(s.email)},${s.confirmedAt!.toISOString()}`);
	await audit('admin_newsletter_export', admin.id, { rows: rows.length });
	return new Response(['email,confirmed_at', ...rows].join('\n') + '\n', {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': 'attachment; filename="newsletter.csv"',
			'cache-control': 'no-store'
		}
	});
};
