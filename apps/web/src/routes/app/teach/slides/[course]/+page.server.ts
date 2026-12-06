import { error } from '@sveltejs/kit';
import { renderSVG } from 'uqr';
import { ORIGIN } from '$app/env/private';
import { md } from '#lib/server/catalog.ts';
import { hasEnded, managedWorkshop, teachable, teachScope } from '#lib/server/workshop.ts';

/** The first sentence of a module intro: the opener shows one line, the course page has the rest. */
const firstSentence = (s: string) => {
	const para = s.trim().split(/\n\s*\n/)[0] ?? '';
	return md(para.match(/^.*?[.!?](?=\s|$)/s)?.[0] ?? para);
};

/** The intro's bullet list ("You will learn how to"), at most four items. */
const bullets = (s: string) => [...s.matchAll(/^[-*] (.+)$/gm)].slice(0, 4).map((m) => m[1]);

/** A QR code as an SVG string, dark on white so phones read it from a projector. */
const qr = (url: string) =>
	renderSVG(url, { border: 1, blackColor: '#121211', whiteColor: '#fff' });

// The deck comes from the course: module intros, the theory decks in #lib/slides and the
// exercise titles. No task text, checks, hints or solutions.
export const load = async ({ locals, params, url }) => {
	const scope = await teachScope(locals.user!);
	const c = scope.allowed ? teachable(scope).find((x) => x.id === params.course) : undefined;
	if (!c) error(404, 'No slides for this course.');
	// Opened from a workshop console: its join code goes on the first and last slide.
	const wid = url.searchParams.get('w');
	const m = wid ? await managedWorkshop(locals.user!, wid) : null;
	const w = m && m.courseId === c.id && !hasEnded(m) ? m : null;
	const join = w && `${ORIGIN}/join/${w.code}`;
	return {
		course: { id: c.id, title: c.title, summary: c.summary, track: c.track ?? null },
		host: new URL(ORIGIN).host,
		join: w && join ? { code: w.code, url: join, qr: qr(join) } : null,
		modules: c.modules.map((m, i) => ({
			id: m.id,
			number: i + 1,
			title: m.title,
			lead: firstSentence(m.intro),
			learn: md(
				bullets(m.intro)
					.map((b) => `- ${b}`)
					.join('\n')
			),
			minutes: m.exercises.reduce((t, e) => t + e.minutes, 0),
			exercises: m.exercises.map((e) => {
				const href = `${ORIGIN}/app/learn/${e.id}`;
				return { id: e.id, title: e.title, minutes: e.minutes, href, qr: qr(href) };
			})
		}))
	};
};
