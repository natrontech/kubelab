import { describe, expect, it } from 'vitest';
import {
	awards,
	mayManage,
	ranking,
	shortName,
	span,
	type Standing,
	workshopStatus
} from './workshop.ts';

const row = (name: string, s: Partial<Standing>): Standing => ({
	id: name,
	name,
	xp: 0,
	done: 0,
	clean: 0,
	pace: null,
	finished: null,
	...s
});

describe('ranking', () => {
	it('orders by XP, then exercises done, then speed, and leaves out who did nothing', () => {
		const rows = [
			row('Idle', {}),
			row('Slow', { xp: 50, done: 3, pace: 12 }),
			row('Fast', { xp: 50, done: 3, pace: 6 }),
			row('More', { xp: 50, done: 4, pace: 20 }),
			row('Top', { xp: 80, done: 2, pace: 9 })
		];
		expect(ranking(rows).map((r) => r.name)).toEqual(['Top', 'More', 'Fast', 'Slow']);
	});
});

describe('awards', () => {
	it('gives each award to its winner and skips awards nobody qualifies for', () => {
		const rows = [
			row('Ada', { xp: 90, done: 5, clean: 1, pace: 8, finished: 2_000 }),
			row('Bob', { xp: 60, done: 3, clean: 3, pace: 5, finished: 1_000 }),
			row('Cy', { xp: 20, done: 2, clean: 0, pace: 2 })
		];
		const got = Object.fromEntries(awards(rows).map((a) => [a.key, a.who.name]));
		// Cy is fastest but has fewer than three exercises.
		expect(got).toEqual({ top: 'Ada', first: 'Bob', fast: 'Bob', clean: 'Bob' });
		expect(awards([row('Idle', {})])).toEqual([]);
	});
});

describe('shortName', () => {
	it('keeps the first name and the last initial', () => {
		expect(shortName('Grace Brewster Hopper')).toBe('Grace H.');
		expect(shortName('  Ada ')).toBe('Ada');
	});
});

const none = { admin: false, orgIds: [], trainer: false };
const trainer = { ...none, trainer: true };
const adminMade = { ownerId: 'admin1', organizationId: null };

describe('mayManage', () => {
	it('lets an assigned trainer run the workshop', () => {
		expect(mayManage(trainer, 't1', adminMade, 'instructor')).toBe(true);
	});
	it('refuses a trainer who is not assigned', () => {
		expect(mayManage(trainer, 't1', adminMade, null)).toBe(false);
		expect(mayManage(trainer, 't1', adminMade, 'learner')).toBe(false);
	});
	it('refuses an instructor member whose trainer role was removed', () => {
		expect(mayManage(none, 't1', adminMade, 'instructor')).toBe(false);
	});
	it('keeps site admins and team admins', () => {
		expect(mayManage(none, 'admin1', adminMade, null)).toBe(false);
		expect(mayManage({ ...none, admin: true }, 'x', adminMade, null)).toBe(true);
		const teamWs = { ownerId: 'o', organizationId: 'org1' };
		expect(mayManage({ ...none, orgIds: ['org1'] }, 'x', teamWs, null)).toBe(true);
		expect(mayManage({ ...none, orgIds: ['org2'] }, 'x', teamWs, null)).toBe(false);
	});
	it('drops the owner of a team workshop who no longer runs the team', () => {
		const teamWs = { ownerId: 'o', organizationId: 'org1' };
		expect(mayManage(none, 'o', teamWs, null)).toBe(false);
		expect(mayManage({ ...none, orgIds: ['org1'] }, 'o', teamWs, null)).toBe(true);
	});
});

describe('span', () => {
	it('renders Swiss time on the server, whatever zone the server runs in', () => {
		// 12:00 UTC on a December day is 13:00 in Bern.
		expect(span(Date.UTC(2026, 11, 7, 12), Date.UTC(2026, 11, 7, 16))).toBe(
			'Mon 7 Dec, 13:00 to 17:00'
		);
		expect(span(Date.UTC(2026, 11, 7, 22, 30), Date.UTC(2026, 11, 8, 1))).toBe(
			'Mon 7 Dec, 23:30 to Tue 8 Dec, 02:00'
		);
	});
});

describe('workshopStatus', () => {
	const h = 3_600_000;
	const w = { startsAt: 10 * h, endsAt: 14 * h, endedAt: null };
	it('follows the clock until someone ends it', () => {
		expect(workshopStatus(w, 9 * h).label).toBe('Upcoming');
		expect(workshopStatus(w, 11 * h).label).toBe('Live');
		expect(workshopStatus(w, 14 * h).label).toBe('Ended');
	});
	it('says canceled when it ended before its start, ended when it ended early', () => {
		expect(workshopStatus({ ...w, endedAt: 2 * h }, 3 * h).label).toBe('Canceled');
		expect(workshopStatus({ ...w, endedAt: 12 * h }, 12 * h).label).toBe('Ended');
	});
});
