// Link preview images: one card per public page and per course. `make og` renders
// them to static/og/<name>.png (og/render.ts). Pages point at them with ogImage().
import type { Course } from '#lib/server/content.ts';
import { EXAM_PAGES } from '#lib/curriculum.ts';
import { plans } from '#lib/plans.ts';

export type Card = {
	eyebrow: string;
	title: string;
	sub: string;
	/** Rows of the dark check card on the right. */
	rows: string[];
};

export const ogImage = (name: string) => `/og/${name}.png`;

const MAX_ROWS = 5;
const clip = (rows: string[], noun: string) =>
	rows.length > MAX_ROWS
		? [...rows.slice(0, MAX_ROWS - 1), `${rows.length - MAX_ROWS + 1} more ${noun}`]
		: rows;

export function cards(courses: Course[]): Record<string, Card> {
	const exercises = courses.reduce((n, c) => n + c.exercises.length, 0);
	const { free, pro, pass, team } = plans;
	return {
		courses: {
			eyebrow: `${courses.length} courses · ${exercises} exercises`,
			title: 'Linux, containers and Kubernetes, hands-on',
			sub: 'Every exercise runs on a VM of your own and checks your work.',
			rows: clip(
				courses.map((c) => c.title),
				'courses'
			)
		},
		pricing: {
			eyebrow: 'Pricing',
			title: 'Start free. Pay for more lab hours.',
			sub: `Try it free with ${free.hours} lab hours. No credit card.`,
			rows: [
				`${free.name}: ${free.hours} lab hours to try`,
				`${pro.name}: ${pro.hours} hours a month, every course`,
				`${pass.name}: ${pass.passDays} days, pay once`,
				`${team.name}: from ${team.minSeats} seats, one invoice`
			]
		},
		workshops: {
			eyebrow: 'Workshops',
			title: 'Kubernetes workshops on real clusters',
			sub: 'A trainer, a cluster for every participant, remote or on site.',
			rows: ['Half day', 'One day', 'Two days']
		},
		// ponytail: German cards only for the German sales pages. Course content is English.
		de: {
			eyebrow: `${exercises} Übungen · CKAD, CKA und CKS`,
			title: 'Ein Cluster nur für dich.',
			sub: 'Jede Übung startet einen Cluster, den nur du nutzt. Im Browser, ohne Installation.',
			rows: [
				'Ein eigener Cluster pro Übung',
				'Automatische Checks',
				'Hinweise, wenn du feststeckst',
				'Übungsprüfungen mit Zeitlimit'
			]
		},
		'de-pricing': {
			eyebrow: 'Preise',
			title: 'Kostenlos starten. Bezahlen, wenn du mehr willst.',
			sub: `Probier es mit ${free.hours} Lab-Stunden aus. Ohne Kreditkarte.`,
			rows: [
				`${free.name}: ${free.hours} Lab-Stunden zum Ausprobieren`,
				`${pro.name}: ${pro.hours} Stunden pro Monat, alle Kurse`,
				`${pass.name}: ${pass.passDays} Tage, einmal bezahlen`,
				`${team.name}: ab ${team.minSeats} Plätzen, eine Rechnung`
			]
		},
		'de-workshops': {
			eyebrow: 'Workshops',
			title: 'Kubernetes-Workshops auf echten Clustern',
			sub: 'Eine Kursleitung und ein Cluster für alle Teilnehmenden, remote oder vor Ort.',
			rows: ['Halber Tag', 'Ein Tag', 'Zwei Tage']
		},
		...Object.fromEntries(
			EXAM_PAGES.map((id) => [
				id,
				{
					eyebrow: `${id.toUpperCase()} preparation`,
					title: `Practice for the ${id.toUpperCase()} on a real cluster`,
					sub: `Hands-on exercises mapped to the ${id.toUpperCase()} curriculum, each on a cluster of your own.`,
					rows: [
						...courses.filter((c) => c.track === id).map((c) => c.title),
						'Automatic checks',
						'Your own k3s cluster'
					]
				}
			])
		),
		help: {
			eyebrow: 'Help',
			title: 'How KubeLab works',
			sub: 'Labs, checks, hints, lab hours, workshops and your account.',
			rows: ['Start a lab', 'Run the checks', 'Take a hint', 'Stop and resume']
		},
		changelog: {
			eyebrow: 'Changelog',
			title: 'What changed in KubeLab',
			sub: 'Every release, from the commits that made it.',
			rows: []
		},
		...Object.fromEntries(
			courses.map((c) => [
				`course-${c.id}`,
				{
					eyebrow: `Course · ${c.exercises.length} exercises · ${c.level}`,
					title: c.title,
					sub: c.summary,
					rows: clip(
						c.modules.map((m) => m.title),
						'modules'
					)
				}
			])
		)
	};
}
