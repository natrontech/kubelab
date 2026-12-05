import { help } from '#lib/server/docs.ts';

export const load = () => ({
	pages: help.map((d) => ({ slug: d.slug, title: d.title, summary: d.summary }))
});
