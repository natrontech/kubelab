// Search over the courses and exercises a learner may open. The server builds the
// index (/app/search.json), the palette filters it in the browser on every key.
import type { CourseColor, CourseIcon } from '#lib/course-look.ts';

export type Hit = {
	kind: 'course' | 'exercise';
	id: string;
	title: string;
	/** Under the title: the summary of a course, "Course · Module" for an exercise. */
	meta: string;
	/** Summary, objectives, tags and module, normalized: matched after the title. */
	text: string;
	href: string;
	icon: CourseIcon;
	color: CourseColor;
	minutes: number;
	done: boolean;
	locked: boolean;
};

/** Lower case, no accents, words split on anything else: "k8s.pod.run" reads "k8s pod run". */
export const norm = (s: string) =>
	s
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

/**
 * A typo that drops letters: "netwrk" finds "networking", "deplymnt" "deployment". The letters
 * keep their order inside one word with the same first letter, at most twice as long.
 */
const dropped = (w: string, s: string) =>
	w.length > 3 &&
	s.split(' ').some((t) => {
		if (t[0] !== w[0] || t.length > 2 * w.length) return false;
		let i = 0;
		for (const c of t) if (c === w[i]) i++;
		return i === w.length;
	});

/**
 * Every word of the query must match. A word that starts a title word counts most, then
 * one that starts a word in the text, then one found anywhere ("map" in "ConfigMap"),
 * then one with dropped letters.
 * Ties keep catalog order, so courses and early exercises come first.
 */
export function search(items: Hit[], q: string, limit = 30): Hit[] {
	const words = norm(q).split(' ').filter(Boolean);
	if (!words.length) return [];
	const scored: { hit: Hit; score: number; i: number }[] = [];
	items.forEach((hit, i) => {
		const title = ` ${norm(hit.title)}`;
		const text = ` ${hit.text}`;
		let score = hit.kind === 'course' ? 2 : 0;
		for (const w of words) {
			if (title.includes(` ${w}`)) score += 10;
			else if (text.includes(` ${w}`)) score += 3;
			else if (title.includes(w) || text.includes(w) || dropped(w, title + text)) score += 1;
			else return;
		}
		if (title.startsWith(` ${words.join(' ')}`)) score += 5;
		scored.push({ hit, score, i });
	});
	return scored
		.sort((a, b) => b.score - a.score || a.i - b.i)
		.slice(0, limit)
		.map((s) => s.hit);
}
