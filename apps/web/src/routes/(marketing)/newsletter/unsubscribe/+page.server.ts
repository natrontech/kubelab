import { fail } from '@sveltejs/kit';
import { idFrom, unsubscribe } from '#lib/server/newsletter.ts';

const id = (url: URL) => idFrom('unsubscribe', url.searchParams.get('t') ?? '');

// GET only shows a button: mail scanners open links, people press buttons.
export const load = ({ url }) => ({ valid: Boolean(id(url)) });

export const actions = {
	default: async ({ url }) => {
		const i = id(url);
		if (!i) return fail(400, { error: 'This link is not valid.' });
		await unsubscribe(i);
		return { done: true };
	}
};
