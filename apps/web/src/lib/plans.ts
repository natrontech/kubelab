// Plan limits. Display prices come from the PRICING env var (kept out of the
// repo until launch); Stripe prices are looked up by these keys.
export type PlanId = 'free' | 'pro' | 'pass' | 'week' | 'team' | 'workshop';
export type Size = 'small' | 'medium' | 'large';

export type Plan = {
	id: PlanId;
	name: string;
	tagline: string;
	/** Lab hours a month, once per account with `once`, or per pass with `perPass`. */
	hours: number;
	once?: boolean;
	/** The hours belong to each pass: they count from its start and end with it. */
	perPass?: boolean;
	sizes: Size[];
	sessionMinutes: number;
	idleMinutes: number;
	persist: boolean;
	certificates: boolean;
	/** Timed practice exams (ADR 0012). */
	exams: boolean;
	/** false: beginner courses only. */
	allCourses: boolean;
	stripe?: { monthly?: string; yearly?: string; once?: string };
	passDays?: number;
	minSeats?: number;
};

export const plans: Record<PlanId, Plan> = {
	free: {
		id: 'free',
		name: 'Free',
		tagline: 'Try the basics on a real cluster.',
		hours: 2,
		once: true,
		sizes: ['small'],
		sessionMinutes: 60,
		idleMinutes: 15,
		persist: true,
		certificates: false,
		exams: false,
		allCourses: false
	},
	pro: {
		id: 'pro',
		name: 'Pro',
		tagline: 'For engineers who practice every week.',
		hours: 60,
		sizes: ['small', 'medium'],
		sessionMinutes: 240,
		idleMinutes: 30,
		persist: true,
		certificates: true,
		exams: true,
		allCourses: true,
		stripe: { monthly: 'pro_monthly', yearly: 'pro_yearly' }
	},
	pass: {
		id: 'pass',
		name: 'Exam Pass',
		tagline: 'Everything in Pro for 90 days. Pay once.',
		hours: 60,
		sizes: ['small', 'medium'],
		sessionMinutes: 240,
		idleMinutes: 30,
		persist: true,
		certificates: true,
		exams: true,
		allCourses: true,
		stripe: { once: 'pass_90d' },
		passDays: 90
	},
	week: {
		id: 'week',
		name: 'Week Pass',
		tagline: 'Every course for 7 days. Pay once.',
		hours: 15,
		perPass: true,
		sizes: ['small'],
		sessionMinutes: 240,
		idleMinutes: 30,
		persist: true,
		certificates: true,
		exams: false,
		allCourses: true,
		stripe: { once: 'pass_7d' },
		passDays: 7
	},
	team: {
		id: 'team',
		name: 'Team',
		tagline: 'Upskill your engineers and see their progress.',
		hours: 60,
		sizes: ['small', 'medium', 'large'],
		sessionMinutes: 480,
		idleMinutes: 30,
		persist: true,
		certificates: true,
		exams: true,
		allCourses: true,
		stripe: { yearly: 'team_seat_yearly' },
		minSeats: 5
	},
	workshop: {
		id: 'workshop',
		name: 'Workshop',
		tagline: 'Granted while you attend a workshop.',
		hours: 20,
		sizes: ['small', 'medium'],
		sessionMinutes: 480,
		idleMinutes: 60,
		persist: true,
		certificates: true,
		exams: false,
		allCourses: true
	}
};

/**
 * Extra lab hours, bought once through Stripe Checkout. A lab uses the plan's hours
 * first, then packs, the one that expires first first. On Free a pack is the small
 * first purchase before Pro: it adds hours, not courses, certificates or exams.
 */
export const hourPack = {
	hours: 20,
	stripe: 'hours_20',
	plans: ['free', 'pro', 'pass', 'week', 'team'] as string[],
	/** Packs bought per account and calendar month. Packs pile up across months, so this caps purchases, not use. */
	perMonth: 3,
	/** Free buys one a month: a learner who needs more is ready for Pro. */
	freePerMonth: 1,
	/** Days a pack stays valid from purchase. Stored per pack, so a change applies to new packs only. */
	days: 365
};

/**
 * Invite a friend: both accounts get `hours` once the new account finished its first
 * exercise, as a pack valid for hourPack.days. An account gets at most `cap` hours this way.
 */
export const invite = { hours: 2, cap: 10 };

/** Minutes an invite adds for an account that already got `got` minutes from invites. */
export const inviteGrant = (got: number) =>
	Math.max(0, Math.min(invite.hours * 60, invite.cap * 60 - got));

export const packsPerMonth = (plan: PlanId) =>
	plan === 'free' ? hourPack.freePerMonth : hourPack.perMonth;

/** What opens() reads of a course. `free`: the modules narrowed Free opens (course.yaml, default 1). */
export type Gated = {
	level: string;
	free: number;
	modules: { exercises: { id: string }[] }[];
	exercises: { id: string }[];
};

/**
 * Whether the plan opens an exercise of this course: the one rule every page asks. Free
 * opens beginner courses, and the first exercise of every other course as a taster.
 * Narrowed Free (`narrow`, see narrowed()) opens the first `free` modules of every course.
 */
export const opens = (
	plan: Pick<Plan, 'allCourses'>,
	course: Gated,
	exerciseId: string,
	narrow = false
) =>
	plan.allCourses ||
	(narrow
		? course.modules
				.slice(0, course.free)
				.some((m) => m.exercises.some((e) => e.id === exerciseId))
		: course.level === 'beginner' || exerciseId === course.exercises[0]?.id);

/** Whether the plan leaves any exercise of the course shut: the course shows a lock. */
export const lockedCourse = (plan: Pick<Plan, 'allCourses'>, course: Gated, narrow = false) =>
	course.exercises.some((e) => !opens(plan, course, e.id, narrow));

/**
 * Whether narrowed Free applies. Only while the switch is on (a Week Pass price and
 * FREE_NARROW_FROM), and only for accounts created on or after that day. Visitors without
 * an account get it from that day on. Older accounts keep today's rule.
 */
export const narrowed = (
	on: boolean,
	from: Date | undefined,
	createdAt?: Date | string | null,
	now = new Date()
) => on && !!from && (createdAt == null ? now : new Date(createdAt)) >= from;

/** FREE_NARROW_FROM: a day as YYYY-MM-DD, from midnight UTC. Unset is undefined. */
export function isoDay(v: string | undefined) {
	if (!v) return undefined;
	const d = new Date(`${v}T00:00:00Z`);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v)
		throw new Error('needs a day as YYYY-MM-DD');
	return d;
}

export type Pack = { minutes: number; boughtAt: Date; expiresAt: Date };

/**
 * Minutes left per pack, earliest expiry first. Plan hours go first: startEnv
 * records the plan minutes left as plan_left, and a lab running past them (until
 * plan_until) draws on packs. A draw takes the pack that expires first among
 * those valid when the lab started.
 *
 * Every pack is valid hourPack.days from its purchase, so the purchase order is the
 * expiry order. expires_at can't be the key: a refund ends a pack early, and sorting
 * on it would move past draws onto the refunded pack and give the older one its hours back.
 */
export function packBalance<P extends Pack>(packs: P[], draws: { at: Date; minutes: number }[]) {
	const left = [...packs]
		.sort((a, b) => +a.boughtAt - +b.boughtAt)
		.map((p) => ({ ...p, left: p.minutes }));
	for (const d of [...draws].sort((a, b) => +a.at - +b.at)) {
		let m = d.minutes;
		for (const p of left) {
			if (m <= 0) break;
			if (p.boughtAt > d.at || p.expiresAt <= d.at) continue;
			const take = Math.min(p.left, m);
			p.left -= take;
			m -= take;
		}
	}
	return left;
}

/** Plans bought once for a number of days: the Exam Pass and the Week Pass. */
export const passPlans = ['week', 'pass'] as const;
export const isPass = (id: string): id is (typeof passPlans)[number] =>
	(passPlans as readonly string[]).includes(id);

/** Milliseconds a refunded pass loses at `at`: the rest of it, or all of it if it had not started. */
export const passLoss = (end: Date, at: Date, plan: PlanId = 'pass') =>
	Math.max(0, Math.min(end.getTime() - at.getTime(), (plans[plan].passDays ?? 0) * 86_400_000));

/**
 * Since when the plan's hours count: per pass from its start (`until`, the pass end, minus
 * passDays), once per account from the first lab, otherwise from the start of the UTC month.
 */
export function hoursFrom(plan: Plan, until: Date | undefined, now = new Date()) {
	if (plan.once) return new Date(0);
	if (plan.perPass && until) return new Date(until.getTime() - (plan.passDays ?? 0) * 86_400_000);
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth()));
}

/** "2 lab hours", "15 lab hours per pass" or "60 lab hours a month". */
export const hoursLabel = (p: Plan) =>
	`${p.hours} lab hours${p.once ? '' : p.perPass ? ' per pass' : ' a month'}`;

/**
 * Staff get Pro without paying: admins, and verified emails whose domain is in
 * STAFF_EMAIL_DOMAINS. The domain matches exactly; a subdomain is another domain.
 */
export function isStaff(
	u: { role?: string | null; email: string; emailVerified: boolean },
	domains: string[]
) {
	if (u.role === 'admin') return true;
	const at = u.email.lastIndexOf('@');
	return u.emailVerified && at > 0 && domains.includes(u.email.slice(at + 1).toLowerCase());
}

// A running workshop outranks a Week Pass: its sessions are longer, and its trainer can stop the lab.
export const rank: PlanId[] = ['free', 'week', 'workshop', 'pass', 'pro', 'team'];
export const better = (a: PlanId, b: PlanId) => (rank.indexOf(a) >= rank.indexOf(b) ? a : b);

export const level = (xp: number) => Math.floor(Math.sqrt(xp / 50)) + 1;
export const xpForLevel = (l: number) => (l - 1) ** 2 * 50;

/** Badges for a number of solved exercises, smallest first. A course badge comes with each finished course. */
export const milestones = [
	[1, 'first-steps'],
	[10, 'ten-exercises'],
	[50, 'fifty-exercises']
] as const;

export const badgeLabel = (b: string) =>
	({
		'first-steps': 'First steps',
		'ten-exercises': '10 exercises',
		'fifty-exercises': '50 exercises'
	})[b] ?? (b.startsWith('course:') ? `Finished ${courseName(b.slice(7))}` : b);

// ponytail: course ids are sentence-case titles in kebab case; look titles up if that ever stops holding.
const courseName = (id: string) => id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' ');
