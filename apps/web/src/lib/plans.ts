// Plan limits. Display prices come from the PRICING env var (kept out of the
// repo until launch); Stripe prices are looked up by these keys.
export type PlanId = 'free' | 'pro' | 'pass' | 'team' | 'workshop';
export type Size = 'small' | 'medium' | 'large';

export type Plan = {
	id: PlanId;
	name: string;
	tagline: string;
	hoursPerMonth: number;
	sizes: Size[];
	sessionMinutes: number;
	idleMinutes: number;
	persist: boolean;
	certificates: boolean;
	/** false: beginner courses only. */
	allCourses: boolean;
	features: string[];
	stripe?: { monthly?: string; yearly?: string; once?: string };
	passDays?: number;
	minSeats?: number;
};

export const plans: Record<PlanId, Plan> = {
	free: {
		id: 'free',
		name: 'Free',
		tagline: 'Learn the basics on a real cluster.',
		hoursPerMonth: 10,
		sizes: ['small'],
		sessionMinutes: 60,
		idleMinutes: 15,
		persist: true,
		certificates: false,
		allCourses: false,
		features: [
			'10 lab hours per month',
			'All beginner courses',
			'Automated checks and hints',
			'Your cluster state is saved'
		]
	},
	pro: {
		id: 'pro',
		name: 'Pro',
		tagline: 'For engineers who practice every week.',
		hoursPerMonth: 60,
		sizes: ['small', 'medium'],
		sessionMinutes: 240,
		idleMinutes: 30,
		persist: true,
		certificates: true,
		allCourses: true,
		features: [
			'60 lab hours per month',
			'Every course and exam simulator',
			'Bigger clusters, multi-node',
			'Completion certificates'
		],
		stripe: { monthly: 'pro_monthly', yearly: 'pro_yearly' }
	},
	pass: {
		id: 'pass',
		name: 'Exam Pass',
		tagline: 'Everything in Pro for 90 days. Pay once.',
		hoursPerMonth: 60,
		sizes: ['small', 'medium'],
		sessionMinutes: 240,
		idleMinutes: 30,
		persist: true,
		certificates: true,
		allCourses: true,
		features: [
			'Everything in Pro',
			'90 days, no subscription',
			'Timed exam simulations',
			'Completion certificates'
		],
		stripe: { once: 'pass_90d' },
		passDays: 90
	},
	team: {
		id: 'team',
		name: 'Team',
		tagline: 'Upskill your engineers and see their progress.',
		hoursPerMonth: 60,
		sizes: ['small', 'medium', 'large'],
		sessionMinutes: 480,
		idleMinutes: 30,
		persist: true,
		certificates: true,
		allCourses: true,
		features: [
			'Everything in Pro, per seat',
			'Team progress dashboard',
			'Invoices and central billing',
			'Private workshops on request'
		],
		stripe: { yearly: 'team_seat_yearly' },
		minSeats: 5
	},
	workshop: {
		id: 'workshop',
		name: 'Workshop',
		tagline: 'Granted while you attend a workshop.',
		hoursPerMonth: 20,
		sizes: ['small', 'medium'],
		sessionMinutes: 480,
		idleMinutes: 60,
		persist: true,
		certificates: true,
		allCourses: true,
		features: []
	}
};

const rank: PlanId[] = ['free', 'workshop', 'pass', 'pro', 'team'];
export const better = (a: PlanId, b: PlanId) => (rank.indexOf(a) >= rank.indexOf(b) ? a : b);

export const level = (xp: number) => Math.floor(Math.sqrt(xp / 50)) + 1;
export const xpForLevel = (l: number) => (l - 1) ** 2 * 50;

export const badgeLabel = (b: string) =>
	({
		'first-steps': 'First steps',
		'ten-exercises': '10 exercises',
		'fifty-exercises': '50 exercises'
	})[b] ?? (b.startsWith('course:') ? `Finished ${b.slice(7).replace(/-/g, ' ')}` : b);
