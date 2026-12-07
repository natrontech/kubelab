// "What's new": the learner-relevant changes per release, from HIGHLIGHTS.yaml at the
// repository root. Trusted repo content, checked once when the server starts.
import { parse } from 'yaml';
import { z } from 'zod';
// Vite inlines it at build time, so the image needs no copy at runtime.
import src from '../../../../../HIGHLIGHTS.yaml?raw';

const Highlight = z.strictObject({
	date: z.iso.date(),
	kind: z.enum(['course', 'exam', 'feature']),
	title: z.string().min(1),
	body: z.string().min(1),
	href: z.string().regex(/^\/[\w\-/#]*$/, 'a path on kubelab.ch'),
	plan: z.enum(['free', 'pro', 'team']).optional()
});
export type Highlight = z.infer<typeof Highlight>;

export function parseHighlights(yaml: string): Highlight[] {
	// Newest first, whatever order the file has: the seen date relies on it.
	return z
		.array(Highlight)
		.parse(parse(yaml) ?? [])
		.sort((a, b) => b.date.localeCompare(a.date));
}

export const highlights = parseHighlights(src);

/**
 * How many highlights, from the newest, the learner has not seen. Seen is the newest date
 * they opened or dismissed. What shipped before the day the account was made counts as seen;
 * a release on the sign-up day still counts as new.
 * ponytail: two releases with highlights on one day share a date, so the second goes unseen
 * by anyone who opened the first. Store a highlight id instead if that ever happens.
 */
export function unseenCount(list: Highlight[], seen: string | null, createdAt: Date) {
	const joined = createdAt.toISOString().slice(0, 10);
	return list.filter((h) => h.date >= joined && (!seen || h.date > seen)).length;
}
