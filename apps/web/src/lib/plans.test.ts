import { describe, expect, it } from 'vitest';
import {
	better,
	hourPack,
	hoursFrom,
	inviteGrant,
	isPass,
	isoDay,
	isStaff,
	lockedCourse,
	narrowed,
	opens,
	packBalance,
	packsPerMonth,
	passLoss,
	plans,
	rank
} from './plans.ts';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const pack = (bought: string, expires: string, minutes = 1200) => ({
	minutes,
	boughtAt: d(bought),
	expiresAt: d(expires)
});
const left = (r: ReturnType<typeof packBalance>) => r.map((p) => p.left);

describe('packBalance', () => {
	it('takes the pack that expires first', () => {
		const r = packBalance(
			[pack('2027-03-01', '2028-02-29'), pack('2027-01-01', '2028-01-01')],
			[{ at: d('2027-04-01'), minutes: 1500 }]
		);
		expect(r.map((p) => p.boughtAt)).toEqual([d('2027-01-01'), d('2027-03-01')]);
		expect(left(r)).toEqual([0, 900]);
	});

	it('does not charge a pack bought after the lab started', () => {
		const r = packBalance(
			[pack('2027-01-01', '2028-01-01'), pack('2027-05-01', '2028-05-01')],
			[{ at: d('2027-04-01'), minutes: 1300 }]
		);
		expect(left(r)).toEqual([0, 1200]);
	});

	it('does not charge a pack that had expired', () => {
		const r = packBalance(
			[pack('2026-01-01', '2027-01-01'), pack('2026-12-01', '2027-12-01')],
			[{ at: d('2027-02-01'), minutes: 60 }]
		);
		expect(left(r)).toEqual([1200, 1140]);
	});

	it('keeps past draws on their pack when a newer pack is refunded', () => {
		// A refund ends pack B early. Its draw-free 20 h are refunded in full, so the
		// 10 h drawn before must stay on pack A, not move to B and give A its hours back.
		const refunded = {
			...pack('2027-01-02', '2028-01-02'),
			expiresAt: new Date('2027-01-03T15:00Z')
		};
		const r = packBalance(
			[pack('2027-01-01', '2028-01-01'), refunded],
			[{ at: new Date('2027-01-03T10:00Z'), minutes: 600 }]
		);
		expect(r.map((p) => [p.boughtAt, p.left])).toEqual([
			[d('2027-01-01'), 600],
			[d('2027-01-02'), 1200]
		]);
	});

	it('charges draws in time order', () => {
		const r = packBalance(
			[pack('2027-01-01', '2028-01-01', 100), pack('2027-02-01', '2028-02-01', 100)],
			[
				{ at: d('2027-03-01'), minutes: 50 },
				{ at: d('2027-01-15'), minutes: 80 }
			]
		);
		expect(left(r)).toEqual([0, 70]);
	});
});

describe('inviteGrant', () => {
	it('gives 2 hours', () => expect(inviteGrant(0)).toBe(120));
	it('fills up to the 10 hour cap', () => expect(inviteGrant(540)).toBe(60));
	it('gives nothing at the cap', () => expect(inviteGrant(600)).toBe(0));
	it('gives nothing past the cap', () => expect(inviteGrant(660)).toBe(0));
});

it('passLoss: a refunded pass gives back its rest, a queued one exactly its days', () => {
	const day = (n: number) => new Date(n * 86_400_000);
	expect(passLoss(day(90), day(30))).toBe(60 * 86_400_000); // running pass
	expect(passLoss(day(180), day(30))).toBe(90 * 86_400_000); // queued behind it
	expect(passLoss(day(90), day(100))).toBe(0); // already over
});

describe('Free as a first purchase', () => {
	const course = {
		level: 'intermediate',
		free: 1,
		modules: [{ exercises: [{ id: 'a' }, { id: 'b' }] }],
		exercises: [{ id: 'a' }, { id: 'b' }]
	};
	it('opens the first exercise of a locked course, not the second', () => {
		expect(opens(plans.free, course, 'a')).toBe(true);
		expect(opens(plans.free, course, 'b')).toBe(false);
		expect(opens(plans.free, { ...course, level: 'beginner' }, 'b')).toBe(true);
		expect(opens(plans.pro, course, 'b')).toBe(true);
	});
	it('opens the first exercise when narrowing is off, whatever `free` says', () => {
		const big = {
			...course,
			free: 1,
			modules: [{ exercises: [{ id: 'a' }] }, { exercises: [{ id: 'b' }] }]
		};
		expect(opens(plans.free, big, 'a', false)).toBe(true);
		expect(opens(plans.free, big, 'b', false)).toBe(false);
		expect(lockedCourse(plans.free, big)).toBe(true);
		expect(lockedCourse(plans.free, { ...big, level: 'beginner' })).toBe(false);
	});
	it('sells Free one pack a month, paid plans more', () => {
		expect(hourPack.plans).toContain('free');
		expect(hourPack.plans).not.toContain('workshop');
		expect(packsPerMonth('free')).toBe(1);
		expect(packsPerMonth('pro')).toBeGreaterThan(1);
	});
});

describe('narrowed Free', () => {
	const ex = (m: number, n: number) =>
		Array.from({ length: n }, (_, i) => ({ id: `m${m}/e${i}` }));
	const modules = [{ exercises: ex(1, 2) }, { exercises: ex(2, 2) }, { exercises: ex(3, 2) }];
	const course = {
		level: 'beginner',
		free: 1,
		modules,
		exercises: modules.flatMap((m) => m.exercises)
	};
	it('opens the first `free` modules of any course, any level', () => {
		expect(opens(plans.free, course, 'm1/e1', true)).toBe(true);
		expect(opens(plans.free, course, 'm2/e0', true)).toBe(false);
		const advanced = { ...course, level: 'advanced' };
		expect(opens(plans.free, advanced, 'm1/e0', true)).toBe(true);
		expect(opens(plans.free, advanced, 'm2/e0', true)).toBe(false);
		expect(lockedCourse(plans.free, course, true)).toBe(true);
	});
	it('opens two modules with free: 2, the wall before the third', () => {
		const two = { ...course, free: 2 };
		expect(opens(plans.free, two, 'm2/e1', true)).toBe(true);
		expect(opens(plans.free, two, 'm3/e0', true)).toBe(false);
	});
	it('keeps the old rule when narrowing is off: a beginner course opens fully', () => {
		expect(opens(plans.free, course, 'm3/e1', false)).toBe(true);
		expect(lockedCourse(plans.free, course, false)).toBe(false);
	});
	it('leaves paid plans open', () => {
		expect(opens(plans.pro, course, 'm3/e1', true)).toBe(true);
		expect(lockedCourse(plans.pass, course, true)).toBe(false);
	});
	it('applies to new accounts and visitors while the switch is on', () => {
		const from = isoDay('2027-01-01');
		expect(narrowed(true, from, new Date('2027-01-01T00:00:00Z'))).toBe(true);
		expect(narrowed(true, from, '2027-03-01T10:00:00Z')).toBe(true);
		// A visitor: from that day on, not before.
		expect(narrowed(true, from, null, new Date('2027-01-01T00:00:00Z'))).toBe(true);
		expect(narrowed(true, from, null, new Date('2026-12-31T23:59:59Z'))).toBe(false);
		// Grandfathered: created before the day.
		expect(narrowed(true, from, new Date('2026-12-31T23:59:59Z'))).toBe(false);
		// Switch off: no Week Pass price, or no day.
		expect(narrowed(false, from, new Date('2027-02-01'))).toBe(false);
		expect(narrowed(true, undefined)).toBe(false);
	});
	it('reads FREE_NARROW_FROM as a day, and refuses anything else', () => {
		expect(isoDay(undefined)).toBeUndefined();
		expect(isoDay('')).toBeUndefined();
		expect(isoDay('2027-01-01')).toEqual(new Date('2027-01-01T00:00:00Z'));
		for (const bad of ['2027-02-30', '2027-13-01', '27-01-01', '2027-01-01T00:00:00Z', 'soon'])
			expect(() => isoDay(bad), bad).toThrow('YYYY-MM-DD');
	});
});

describe('isStaff', () => {
	const domains = ['natron.io'];
	const u = (email: string, emailVerified = true, role: string | null = 'user') => ({
		email,
		emailVerified,
		role
	});

	it('matches the domain after the @ exactly, in any case', () => {
		expect(isStaff(u('a@natron.io'), domains)).toBe(true);
		expect(isStaff(u('A@Natron.IO'), domains)).toBe(true);
		expect(isStaff(u('a@dev.natron.io'), domains)).toBe(false);
		expect(isStaff(u('a@natron.io.evil.test'), domains)).toBe(false);
		expect(isStaff(u('a@notnatron.io'), domains)).toBe(false);
		expect(isStaff(u('natron.io'), domains)).toBe(false);
	});

	it('needs a verified email', () => {
		expect(isStaff(u('a@natron.io', false), domains)).toBe(false);
	});

	it('gives every admin Pro, and nobody when the list is empty', () => {
		expect(isStaff(u('a@example.test', false, 'admin'), [])).toBe(true);
		expect(isStaff(u('a@natron.io'), [])).toBe(false);
	});
});

describe('Week Pass', () => {
	it('ranks above Free and below a running workshop', () => {
		expect(rank).toEqual(['free', 'week', 'workshop', 'pass', 'pro', 'team']);
		expect(better('week', 'free')).toBe('week');
		expect(better('week', 'workshop')).toBe('workshop');
		expect(better('week', 'pass')).toBe('pass');
		expect(better('pro', 'week')).toBe('pro');
	});

	it('is a pass with its own hours, and may buy packs', () => {
		expect(isPass('week')).toBe(true);
		expect(isPass('pass')).toBe(true);
		expect(isPass('pro')).toBe(false);
		expect(plans.week.perPass).toBe(true);
		expect(
			Object.values(plans)
				.filter((p) => p.perPass)
				.map((p) => p.id)
		).toEqual(['week']);
		expect(plans.week).toMatchObject({
			hours: 15,
			passDays: 7,
			sizes: ['small'],
			exams: false
		});
		expect(hourPack.plans).toContain('week');
	});

	it('loses its own days on a refund, not the Exam Pass days', () => {
		const at = d('2027-01-01');
		expect(passLoss(d('2027-03-01'), at, 'week')).toBe(7 * 86_400_000);
		expect(passLoss(d('2027-03-01'), at)).toBe(59 * 86_400_000);
	});

	it('counts hours from the pass start, not the month', () => {
		const now = new Date('2027-01-20T12:00:00Z');
		// Two passes in one UTC month: each counts from its own start.
		expect(hoursFrom(plans.week, d('2027-01-15'), now)).toEqual(d('2027-01-08'));
		expect(hoursFrom(plans.week, d('2027-01-22'), now)).toEqual(d('2027-01-15'));
		// A pass across a month boundary counts from its start in the old month.
		expect(hoursFrom(plans.week, d('2027-02-03'), d('2027-02-01'))).toEqual(d('2027-01-27'));
		// Pro counts from the month, Free from the first lab.
		expect(hoursFrom(plans.pro, undefined, now)).toEqual(d('2027-01-01'));
		expect(hoursFrom(plans.free, undefined, now)).toEqual(new Date(0));
	});
});
