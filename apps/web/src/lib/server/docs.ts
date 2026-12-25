// Markdown pages from the repo, rendered once on the server: legal texts, help
// pages and the changelog. Trusted repo content (see .claude/rules/frontend.md).
import { md } from '#lib/server/catalog.ts';
import { duration } from '#lib/format.ts';
import { hourPack, invite, plans } from '#lib/plans.ts';
// Vite inlines it at build time, so the image needs no copy at runtime.
import changelogSrc from '../../../../../CHANGELOG.md?raw';

export type Doc = { slug: string; title: string; summary: string; html: string };

// Help pages write {{pro.hours}} instead of a number, so plans.ts stays the only source.
const planFacts = new Map<string, string>();
for (const p of Object.values(plans)) {
	planFacts.set(`${p.id}.name`, p.name);
	planFacts.set(`${p.id}.hours`, String(p.hours));
	planFacts.set(`${p.id}.session`, duration(p.sessionMinutes));
	planFacts.set(`${p.id}.idle`, duration(p.idleMinutes));
	if (p.passDays) planFacts.set(`${p.id}.days`, String(p.passDays));
	if (p.minSeats) planFacts.set(`${p.id}.seats`, String(p.minSeats));
}
planFacts.set('pack.hours', String(hourPack.hours));
planFacts.set('pack.perMonth', String(hourPack.perMonth));
planFacts.set('pack.days', String(hourPack.days));
planFacts.set('invite.hours', String(invite.hours));
planFacts.set('invite.cap', String(invite.cap));

// What Free opens: the old rule, and narrowed Free (narrowFor() in lib/server/marketing.ts).
const freeCourses = (narrow: boolean) =>
	new Map([
		[
			'free.courses',
			narrow
				? `The ${plans.free.name} plan opens the first modules of every course. The rest needs a paid plan or a workshop.`
				: `The ${plans.free.name} plan covers the beginner courses. Advanced courses need a paid plan or a workshop.`
		],
		[
			'free.coursesOnly',
			narrow ? 'Only the first modules of every course.' : 'Beginner courses only.'
		]
	]);

export function fillPlans(src: string, narrow = false) {
	const courses = freeCourses(narrow);
	return src.replace(/\{\{([\w.]+)\}\}/g, (_, key: string) => {
		const v = courses.get(key) ?? planFacts.get(key);
		if (v === undefined) throw new Error(`Unknown plan placeholder {{${key}}}`);
		return v;
	});
}

// Files may start with "01-" to set the order; the slug drops it.
function docs(files: Record<string, unknown>, fill = (s: string) => s): Doc[] {
	return Object.keys(files)
		.sort()
		.map((path) => {
			const src = fill(String(files[path]));
			return {
				slug: path.replace(/^.*\/(\d+-)?|\.md$/g, ''),
				title: src.match(/^# (.+)$/m)?.[1] ?? '',
				// The first paragraph line after the title.
				summary: src.match(/^# .+\n+([^#|\n].*)$/m)?.[1] ?? '',
				html: md(src)
			};
		});
}

// import.meta.glob takes literal arguments only.
export const legal = docs(
	import.meta.glob('/src/lib/legal/*.md', { query: '?raw', import: 'default', eager: true })
);
// German texts, ADR 0013. Each English file has one with the same name.
export const legalDe = docs(
	import.meta.glob('/src/lib/legal/de/*.md', { query: '?raw', import: 'default', eager: true })
);
const helpFiles = import.meta.glob('/src/lib/help/*.md', {
	query: '?raw',
	import: 'default',
	eager: true
});
export const help = docs(helpFiles, fillPlans);
/** The help pages under narrowed Free. */
export const helpNarrow = docs(helpFiles, (s) => fillPlans(s, true));
export const changelog = md(changelogSrc);
