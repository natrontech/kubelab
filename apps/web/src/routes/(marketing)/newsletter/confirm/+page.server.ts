import { fail } from '@sveltejs/kit';
import { confirm, idFrom } from '#lib/server/newsletter.ts';

const id = (url: URL) => idFrom('confirm', url.searchParams.get('t') ?? '');

// GET only shows a button: mail scanners open links, people press buttons.
export const load = ({ url }) => ({ valid: Boolean(id(url)) });

export const actions = {
	default: async ({ url }) => {
		const i = id(url);
		if (!i) return fail(400, { error: 'invalid' as const });
		if (!(await confirm(i))) return fail(410, { error: 'expired' as const });
		return { done: true };
	}
};
