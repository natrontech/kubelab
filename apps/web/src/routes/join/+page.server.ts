import { redirect } from '@sveltejs/kit';
import { formatCode, isCode } from '#lib/workshop.ts';

// The code form submits with GET, so it works without JavaScript.
export const load = ({ url }) => {
	const raw = url.searchParams.get('code');
	if (raw === null) return { code: '', error: '' };
	const code = formatCode(raw);
	if (isCode(code)) redirect(303, `/join/${code}`);
	return { code, error: 'Codes have 8 letters and digits, like ABCD-EFGH.' };
};
