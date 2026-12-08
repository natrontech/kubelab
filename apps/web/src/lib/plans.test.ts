import { describe, expect, it } from 'vitest';
import {
	hourPack,
	inviteGrant,
	isStaff,
	opens,
	packBalance,
	packsPerMonth,
	passLoss,
	plans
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
	const course = { level: 'intermediate', exercises: [{ id: 'a' }, { id: 'b' }] };
	it('opens the first exercise of a locked course, not the second', () => {
		expect(opens(plans.free, course, 'a')).toBe(true);
		expect(opens(plans.free, course, 'b')).toBe(false);
		expect(opens(plans.free, { ...course, level: 'beginner' }, 'b')).toBe(true);
		expect(opens(plans.pro, course, 'b')).toBe(true);
	});
	it('sells Free one pack a month, paid plans more', () => {
		expect(hourPack.plans).toContain('free');
		expect(hourPack.plans).not.toContain('workshop');
		expect(packsPerMonth('free')).toBe(1);
		expect(packsPerMonth('pro')).toBeGreaterThan(1);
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
