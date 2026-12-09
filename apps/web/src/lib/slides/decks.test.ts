import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '#lib/server/content.ts';
import { decks, selfStudy } from './decks.ts';

// Keeps the concept cards and the exercises in step. Static: no lab, no model.
const modules = loadContent(resolve(import.meta.dirname, '../../../../../content')).flatMap(
	(c) => c.modules
);

// Chapters without a deck yet. The list may only shrink: a chapter that gets a deck leaves it.
const noDeck = [
	'kubernetes-advanced/scheduling',
	'kubernetes-advanced/pro',
	'cluster-administration/access',
	'cluster-administration/node-runtime',
	'cluster-administration/control-plane',
	'kubernetes-security/cluster-setup',
	'kubernetes-security/cluster-hardening',
	'kubernetes-security/system-hardening',
	'kubernetes-security/microservice-vulnerabilities',
	'kubernetes-security/supply-chain',
	'kubernetes-security/runtime-security'
];

describe('concept cards', () => {
	it('every chapter has a deck or stands on the list without one', () => {
		for (const m of modules) expect(Boolean(decks[m.id]), m.id).toBe(!noDeck.includes(m.id));
		const ids = new Set(modules.map((m) => m.id));
		for (const id of [...Object.keys(decks), ...noDeck, ...selfStudy])
			expect(ids.has(id), `${id} is no chapter`).toBe(true);
	});

	for (const id of selfStudy) {
		const deck = decks[id];
		const mod = modules.find((m) => m.id === id)!;

		it(`${id}: at most five cards, each at most three points and 45 words`, () => {
			expect(deck.length).toBeLessThanOrEqual(5);
			for (const c of deck) {
				expect(c.points.length, c.title).toBeLessThanOrEqual(3);
				expect(c.points.join(' ').split(/\s+/).length, c.title).toBeLessThanOrEqual(45);
				expect(c.alt, c.title).not.toBe('');
			}
		});

		it(`${id}: every kubectl command on a card is one the exercises use`, () => {
			const used = mod.exercises.map((e) => [e.solution, ...e.hints].join('\n')).join('\n');
			expect(used, 'solutions and hints to compare with').not.toBe('');
			for (const c of deck)
				for (const p of c.points)
					for (const [, cmd] of p.matchAll(/`(kubectl [a-z-]+)/g))
						expect(used, `${c.title}: ${cmd}`).toContain(cmd);
		});
	}
});
