import { error } from '@sveltejs/kit';
import { ORIGIN } from '$app/env/private';
import { md } from '#lib/server/catalog.ts';
import { teachable, teachScope } from '#lib/server/workshop.ts';

/** The first sentence of a module intro: the slide shows one line, the course page has the rest. */
const firstSentence = (s: string) => {
	const para = s.trim().split(/\n\s*\n/)[0] ?? '';
	return md(para.match(/^.*?[.!?](?=\s|$)/s)?.[0] ?? para);
};

/** The intro's bullet list ("You will learn how to"), at most four items. */
const bullets = (s: string) => [...s.matchAll(/^[-*] (.+)$/gm)].slice(0, 4).map((m) => m[1]);

// Slides from the course data: titles, objectives and topics. Task text only:
// no checks, hints or solutions, like the public exercise pages.
export const load = async ({ locals, params }) => {
	const scope = await teachScope(locals.user!);
	const c = scope.allowed ? teachable(scope).find((x) => x.id === params.course) : undefined;
	if (!c) error(404, 'No slides for this course.');
	let slide = 2; // 1 is the title, 2 the course map.
	let n = 0;
	const modules = c.modules.map((m, i) => ({
		number: i + 1,
		slide: ++slide,
		title: m.title,
		lead: firstSentence(m.intro),
		learn: md(
			bullets(m.intro)
				.map((b) => `- ${b}`)
				.join('\n')
		),
		minutes: m.exercises.reduce((t, e) => t + e.minutes, 0),
		exercises: m.exercises.map((e) => ({
			number: ++n,
			slide: ++slide,
			title: e.title,
			minutes: e.minutes,
			difficulty: e.difficulty,
			objectives: e.objectives.slice(0, 3),
			concepts: e.concepts
		}))
	}));
	return {
		course: { id: c.id, title: c.title, summary: c.summary, track: c.track ?? null },
		host: new URL(ORIGIN).host,
		modules,
		total: slide + 1
	};
};
