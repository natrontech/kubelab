import { error } from '@sveltejs/kit';
import { md } from '#lib/server/catalog.ts';

const docs = import.meta.glob('/src/lib/legal/*.md', {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

export const load = ({ params }) => {
	const src = docs[`/src/lib/legal/${params.doc}.md`];
	if (!src) error(404, 'This page does not exist.');
	return { html: md(src), title: src.match(/^# (.+)$/m)?.[1] ?? params.doc };
};
