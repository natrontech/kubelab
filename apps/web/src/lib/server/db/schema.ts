import { sql } from 'drizzle-orm';
import {
	bigint,
	boolean,
	customType,
	date,
	index,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	real,
	text,
	timestamp,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';
import { user, organization } from './auth.schema';

export * from './auth.schema';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const created = () => ts('created_at').notNull().defaultNow();

// Lab plane. The Go orchestrator and gateway read and write these with plain
// SQL (services/lab). Keep column names in sync.

export const environment = pgTable(
	'environment',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		size: text('size').notNull().default('small'),
		topology: text('topology').notNull().default('k3s'),
		// requested | provisioning | ready | stopping | stopped | failed
		state: text('state').notNull().default('requested'),
		vmId: uuid('vm_id'),
		persist: boolean('persist').notNull().default(true),
		workshopId: uuid('workshop_id'),
		idleMinutes: integer('idle_minutes').notNull().default(15),
		// How often reap gave the request a new VM after a boot hung (orchestrator).
		requeues: integer('requeues').notNull().default(0),
		requestedAt: ts('requested_at').notNull().defaultNow(),
		readyAt: ts('ready_at'),
		lastActivityAt: ts('last_activity_at').notNull().defaultNow(),
		expiresAt: ts('expires_at').notNull(),
		stoppedAt: ts('stopped_at'),
		updatedAt: ts('updated_at').notNull().defaultNow(),
		error: text('error'),
		// Plan minutes left at the start and when they end (month end; null for a
		// once plan). Running past them draws on hour packs (lab.ts packsOf).
		planLeft: integer('plan_left'),
		planUntil: ts('plan_until')
	},
	(t) => [
		// One active environment per learner.
		uniqueIndex('environment_one_active')
			.on(t.userId)
			.where(sql`state IN ('requested','provisioning','ready','stopping')`),
		index('environment_state').on(t.state),
		index('environment_user_requested').on(t.userId, t.requestedAt)
	]
);

export const vm = pgTable(
	'vm',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		provider: text('provider').notNull(),
		providerId: text('provider_id'),
		size: text('size').notNull(),
		// creating | booting | ready | rebuilding | quarantined | deleting | deleted
		state: text('state').notNull(),
		envId: uuid('env_id'),
		ip: text('ip'),
		bootKeyHash: text('boot_key_hash').notNull(),
		agentKeyHash: text('agent_key_hash'),
		generation: integer('generation').notNull().default(1),
		createdAt: created(),
		paidUntil: ts('paid_until').notNull(),
		readyAt: ts('ready_at'),
		lastSeenAt: ts('last_seen_at'),
		deletedAt: ts('deleted_at'),
		updatedAt: ts('updated_at').notNull().defaultNow(),
		error: text('error'),
		// Set by an admin's quarantine (ADR 0021): the VM loses egress at once, is archived as
		// evidence, never recycled, and deleted once this passes. Hetzner bills it until then.
		quarantineUntil: ts('quarantine_until'),
		// The running lab's egress counts from the meter, written by the orchestrator every
		// minute (ADR 0021). Counts only: no names, no addresses.
		traffic: jsonb('traffic').$type<import('#lib/fleet.ts').Traffic>()
	},
	(t) => [index('vm_state_size').on(t.state, t.size), index('vm_provider_id').on(t.providerId)]
);

// Who used which VM and address when, for abuse reports (ADR 0004). The
// orchestrator opens a row when it starts activating an environment (before
// any restored workload runs) and closes it on release. At most one open row
// per environment. No foreign keys: rows outlive deleted accounts and VMs for 90 days.
export const vmAssignment = pgTable(
	'vm_assignment',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id').notNull(),
		environmentId: uuid('environment_id').notNull(),
		vmId: uuid('vm_id').notNull(),
		// The VM's address or IPv6 /64, as in vm.ip.
		ip: text('ip'),
		startedAt: ts('started_at').notNull().defaultNow(),
		endedAt: ts('ended_at')
	},
	(t) => [
		index('vm_assignment_started').on(t.startedAt),
		uniqueIndex('vm_assignment_open')
			.on(t.environmentId)
			.where(sql`${t.endedAt} IS NULL`)
	]
);

// Abuse flags: the orchestrator's threshold rules over the egress meter's counts (ADR 0021).
// One row per lab and rule. evidence is our own text; names holds the refused hosts, learner
// text, first seen first. n is the rule's count, frozen at dismissal: a dismissed flag opens
// again at ten times that. No foreign keys: rows outlive deleted accounts and VMs for 90 days
// after last_seen, like vm_assignment; a dismissed flag 30 days after.
export const labFlag = pgTable(
	'lab_flag',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id').notNull(),
		environmentId: uuid('environment_id').notNull(),
		vmId: uuid('vm_id').notNull(),
		ip: text('ip'),
		rule: text('rule').notNull(),
		// low | medium | high
		severity: text('severity').notNull(),
		evidence: text('evidence').notNull(),
		names: text('names')
			.array()
			.notNull()
			.default(sql`'{}'`),
		n: bigint('n', { mode: 'number' }).notNull().default(0),
		firstSeen: ts('first_seen').notNull().defaultNow(),
		lastSeen: ts('last_seen').notNull().defaultNow(),
		dismissedAt: ts('dismissed_at'),
		dismissedBy: text('dismissed_by')
	},
	(t) => [
		uniqueIndex('lab_flag_env_rule').on(t.environmentId, t.rule),
		index('lab_flag_user').on(t.userId),
		index('lab_flag_last_seen').on(t.lastSeen)
	]
);

// Workshops reserve warm VMs ahead of their start.
export const poolReservation = pgTable('pool_reservation', {
	id: uuid('id').primaryKey().defaultRandom(),
	// Deleting a workshop (or its owner's account) ends its warm VMs.
	workshopId: uuid('workshop_id').references(() => workshop.id, { onDelete: 'cascade' }),
	size: text('size').notNull(),
	count: integer('count').notNull(),
	startsAt: ts('starts_at').notNull(),
	endsAt: ts('ends_at').notNull()
});

// Learning.

export const exerciseProgress = pgTable(
	'exercise_progress',
	{
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		exerciseId: text('exercise_id').notNull(),
		checksPassed: integer('checks_passed').notNull().default(0),
		checksTotal: integer('checks_total').notNull().default(0),
		hintsUsed: integer('hints_used').notNull().default(0),
		solutionViewed: boolean('solution_viewed').notNull().default(false),
		startedAt: created(),
		completedAt: ts('completed_at'),
		xp: integer('xp').notNull().default(0)
	},
	(t) => [primaryKey({ columns: [t.userId, t.exerciseId] })]
);

export const checkRun = pgTable(
	'check_run',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		envId: uuid('env_id'),
		exerciseId: text('exercise_id').notNull(),
		passed: integer('passed').notNull(),
		total: integer('total').notNull(),
		results: jsonb('results').notNull(),
		createdAt: created()
	},
	// check_run_created: /admin/insights counts the check runs of a period.
	(t) => [
		index('check_run_user').on(t.userId, t.createdAt),
		index('check_run_created').on(t.createdAt)
	]
);

export const xpEvent = pgTable(
	'xp_event',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		amount: integer('amount').notNull(),
		reason: text('reason').notNull(), // exercise | streak | badge
		ref: text('ref'),
		createdAt: created()
	},
	(t) => [index('xp_event_user').on(t.userId, t.createdAt)]
);

export const badge = pgTable(
	'badge',
	{
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		badge: text('badge').notNull(),
		awardedAt: created()
	},
	(t) => [primaryKey({ columns: [t.userId, t.badge] })]
);

export const certificate = pgTable(
	'certificate',
	{
		id: uuid('id').primaryKey().defaultRandom(), // public verification id
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		courseId: text('course_id').notNull(),
		name: text('name').notNull(), // name printed on the certificate
		issuedAt: created(),
		revokedAt: ts('revoked_at'),
		// The learner's own subscription row whose plan issued it (Pro or a pass). A withdrawal
		// or refund of that purchase takes it back. Null: Team, a workshop, or issued before.
		purchase: text('purchase'),
		// Exercises in the course at issue: a course that grows must not change the claim.
		// Null for certificates issued before this column.
		exercises: integer('exercises')
	},
	(t) => [uniqueIndex('certificate_user_course').on(t.userId, t.courseId)]
);

// Practice exams (ADR 0012). Definitions live in src/lib/exams.ts. No XP, no certificates.

export const examAttempt = pgTable(
	'exam_attempt',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		examId: text('exam_id').notNull(),
		seed: integer('seed').notNull(), // drew the tasks below
		// active | finished (the learner ended it in time) | expired (the time ran out)
		state: text('state').notNull().default('active'),
		startedAt: ts('started_at').notNull().defaultNow(),
		deadlineAt: ts('deadline_at').notNull(),
		finishedAt: ts('finished_at'),
		score: integer('score'), // percent, set when the attempt ends
		passed: boolean('passed')
	},
	(t) => [
		// One running exam per learner.
		uniqueIndex('exam_attempt_one_active')
			.on(t.userId)
			.where(sql`state = 'active'`),
		index('exam_attempt_user').on(t.userId, t.startedAt)
	]
);

export const examTask = pgTable(
	'exam_task',
	{
		attemptId: uuid('attempt_id')
			.notNull()
			.references(() => examAttempt.id, { onDelete: 'cascade' }),
		position: integer('position').notNull(), // 1-based, the order the learner sees
		exerciseId: text('exercise_id').notNull(),
		flagged: boolean('flagged').notNull().default(false),
		preparedAt: ts('prepared_at'), // setup ran; checks only count after it
		checksPassed: integer('checks_passed').notNull().default(0),
		checksTotal: integer('checks_total').notNull(),
		results: jsonb('results'), // the last check run before the time ran out
		checkedAt: ts('checked_at')
	},
	(t) => [primaryKey({ columns: [t.attemptId, t.position] })]
);

// Workshops.

export const workshop = pgTable('workshop', {
	id: uuid('id').primaryKey().defaultRandom(),
	organizationId: text('organization_id').references(() => organization.id, {
		onDelete: 'set null'
	}),
	ownerId: text('owner_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	title: text('title').notNull(),
	code: text('code').notNull().unique(),
	courseId: text('course_id').notNull(),
	size: text('size').notNull().default('small'),
	seats: integer('seats').notNull(),
	startsAt: ts('starts_at').notNull(),
	endsAt: ts('ends_at').notNull(),
	broadcast: text('broadcast'), // banner shown in every participant's player
	broadcastAt: ts('broadcast_at'),
	endedAt: ts('ended_at'),
	createdAt: created()
});

export const workshopMember = pgTable(
	'workshop_member',
	{
		workshopId: uuid('workshop_id')
			.notNull()
			.references(() => workshop.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		role: text('role').notNull().default('learner'), // learner | instructor
		joinedAt: created()
	},
	(t) => [primaryKey({ columns: [t.workshopId, t.userId] })]
);

export const helpRequest = pgTable(
	'help_request',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		workshopId: uuid('workshop_id')
			.notNull()
			.references(() => workshop.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		exerciseId: text('exercise_id'),
		kind: text('kind').notNull().default('help'), // help | question | problem
		message: text('message').notNull(),
		status: text('status').notNull().default('open'), // open | resolved
		resolvedBy: text('resolved_by'),
		createdAt: created(),
		resolvedAt: ts('resolved_at')
	},
	(t) => [
		// One open request per learner, exercise and kind: a double click cannot add a second.
		uniqueIndex('help_request_open')
			.on(t.workshopId, t.userId, t.exerciseId, t.kind)
			.where(sql`status = 'open'`)
	]
);

// Billing. Entitlements are derived from Stripe webhooks only.

export const subscription = pgTable(
	'subscription',
	{
		id: text('id').primaryKey(), // Stripe subscription id, or 'pass_<checkout id>'
		userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
		organizationId: text('organization_id').references(() => organization.id, {
			onDelete: 'cascade'
		}),
		stripeCustomerId: text('stripe_customer_id').notNull(),
		plan: text('plan').notNull(),
		status: text('status').notNull(),
		seats: integer('seats').notNull().default(1),
		currentPeriodEnd: ts('current_period_end').notNull(),
		updatedAt: ts('updated_at').notNull().defaultNow()
	},
	(t) => [index('subscription_user').on(t.userId), index('subscription_org').on(t.organizationId)]
);

export const stripeEvent = pgTable('stripe_event', {
	id: text('id').primaryKey(),
	type: text('type').notNull(),
	receivedAt: created()
});

// Product analytics: our own events, no third party.
export const event = pgTable(
	'event',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: text('user_id'),
		name: text('name').notNull(),
		props: jsonb('props'),
		createdAt: created()
	},
	// event_user: the retention job reads each account's last activity, deletion unlinks events.
	// event_name_user: an account's last sign-in from the index alone (admin users list).
	(t) => [
		index('event_name_created').on(t.name, t.createdAt),
		index('event_user').on(t.userId, t.createdAt),
		index('event_name_user').on(t.name, t.userId, t.createdAt)
	]
);

// Support: inbound mail (Resend webhook), the cancel form and the in-app Help panel (support.ts).
export const supportMessage = pgTable(
	'support_message',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		resendId: text('resend_id').unique(), // Resend's email_id: a retried webhook stores nothing twice
		fromAddress: text('from_address').notNull(),
		subject: text('subject').notNull(),
		text: text('text').notNull(),
		userId: text('user_id'),
		status: text('status').notNull().default('new'), // new | answered | escalated | closed
		// A reply Claude drafted (admin MCP, support scope). An admin sends it from /admin/support.
		draft: text('draft'),
		// 'app': a signed-in learner wrote it in the Help panel. Else mail. Until the account's
		// address is confirmed, userId proves the account, not the address.
		source: text('source').notNull().default('mail'),
		kind: text('kind'), // bug | question | idea | billing, from the Help panel
		// What the Help panel attached, built on the server from our own rows (support.ts context()).
		context: jsonb('context'),
		// When the learner last opened the thread: a staff reply after it is unread.
		seenAt: ts('seen_at'),
		createdAt: created()
	},
	(t) => [index('support_message_user').on(t.userId, t.createdAt)]
);

// The thread under an in-app message: staff replies and the learner's answers.
export const supportReply = pgTable(
	'support_reply',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		messageId: uuid('message_id')
			.notNull()
			.references(() => supportMessage.id, { onDelete: 'cascade' }),
		staff: boolean('staff').notNull(),
		userId: text('user_id'), // the author: the learner or an admin
		text: text('text').notNull(),
		// Set when the reply went out by mail because the learner had not read it in the app.
		mailedAt: ts('mailed_at'),
		createdAt: created()
	},
	(t) => [index('support_reply_message').on(t.messageId, t.createdAt)]
);

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

// A screenshot the learner chose to add in the Help panel. The panel redraws it as a JPEG
// without EXIF; the server only checks it is a JPEG of at most 1 MB and 4096 px a side, so a
// direct POST can still carry the sender's own metadata. Only admins see it.
export const supportScreenshot = pgTable('support_screenshot', {
	messageId: uuid('message_id')
		.primaryKey()
		.references(() => supportMessage.id, { onDelete: 'cascade' }),
	jpeg: bytea('jpeg').notNull(),
	createdAt: created()
});

// Newsletter, double opt-in. Unconfirmed rows go after 7 days (mail-jobs.ts); unsubscribing
// deletes the row. Links carry the id signed with NEWSLETTER_SECRET (token.ts), never the address.
export const subscriber = pgTable('newsletter_subscriber', {
	id: uuid('id').primaryKey().defaultRandom(),
	email: text('email').notNull().unique(),
	confirmedAt: ts('confirmed_at'),
	createdAt: created() // reset when a confirmation mail goes out again
});

// One row per issue. `key` is the SHA-256 of subject and text: sending the same issue again
// resumes it (newsletter.ts sendToAll).
export const newsletterIssue = pgTable('newsletter_issue', {
	id: uuid('id').primaryKey().defaultRandom(),
	key: text('key').notNull().unique(),
	subject: text('subject').notNull(),
	body: text('body').notNull(),
	createdAt: created()
});

// One row per issue and subscriber, written before the mail goes out and deleted when it fails,
// so nobody gets an issue twice. Unsubscribing deletes these rows with the subscriber.
export const newsletterDelivery = pgTable(
	'newsletter_delivery',
	{
		issueId: uuid('issue_id')
			.notNull()
			.references(() => newsletterIssue.id, { onDelete: 'cascade' }),
		subscriberId: uuid('subscriber_id')
			.notNull()
			.references(() => subscriber.id, { onDelete: 'cascade' }),
		sentAt: ts('sent_at').notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.issueId, t.subscriberId] })]
);

// Per-user settings that Better Auth does not own.
export const userPref = pgTable('user_pref', {
	userId: text('user_id')
		.primaryKey()
		.references(() => user.id, { onDelete: 'cascade' }),
	timezone: text('timezone').notNull().default('UTC'),
	streakMail: boolean('streak_mail').notNull().default(true),
	productMail: boolean('product_mail').notNull().default(false),
	workshopMail: boolean('workshop_mail').notNull().default(true),
	onboarding: jsonb('onboarding'), // answers from /app/welcome, and offers dismissed (events.ts)
	// The newest "What's new" highlight the learner opened or dismissed (highlights.ts).
	whatsNewSeen: date('whats_new_seen', { mode: 'string' }),
	updatedAt: ts('updated_at').notNull().defaultNow()
});

// Operational switches. 'labs_paused' = 'true' stops new labs (the orchestrator reads it).
/** Bought hour packs, one row per checkout session. expires_at is fixed at purchase. */
export const labPack = pgTable(
	'lab_pack',
	{
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		minutes: integer('minutes').notNull(),
		boughtAt: ts('bought_at').notNull(),
		expiresAt: ts('expires_at').notNull(),
		// A refund or a dispute of this payment ends the pack.
		paymentIntent: text('payment_intent'),
		// The buyer's Stripe customer: a team member who buys packs has no subscription row.
		customer: text('customer')
	},
	(t) => [index('lab_pack_user').on(t.userId, t.boughtAt)]
);

/** An account's invite code, and who invited it (server/referral.ts). Made on first use. */
export const referral = pgTable(
	'referral',
	{
		userId: text('user_id')
			.primaryKey()
			.references(() => user.id, { onDelete: 'cascade' }),
		code: text('code').notNull().unique(),
		referredBy: text('referred_by').references(() => user.id, { onDelete: 'set null' }),
		createdAt: ts('created_at').notNull().defaultNow(),
		// Set when both sides got their hours.
		rewardedAt: ts('rewarded_at')
	},
	(t) => [index('referral_referred_by').on(t.referredBy)]
);

export const setting = pgTable('setting', {
	key: text('key').primaryKey(),
	value: text('value').notNull(),
	updatedBy: text('updated_by'),
	updatedAt: ts('updated_at').notNull().defaultNow()
});

// Unexpected server errors (status 500 and up) from handleError, one row per kind.
// No user, address, body, query string or stack: the message is scrubbed (errors.ts).
// Rows go 30 days after they were last seen.
export const serverError = pgTable(
	'server_error',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		route: text('route').notNull(), // SvelteKit route id, '(none)' without one
		status: integer('status').notNull(),
		name: text('name').notNull(), // error code if any, else its class name
		message: text('message').notNull(),
		count: integer('count').notNull().default(1),
		firstSeen: ts('first_seen').notNull().defaultNow(),
		lastSeen: ts('last_seen').notNull().defaultNow(),
		resolvedAt: ts('resolved_at') // cleared when the error comes back
	},
	(t) => [
		uniqueIndex('server_error_kind').on(t.route, t.status, t.name, t.message),
		index('server_error_last_seen').on(t.lastSeen)
	]
);

// The warm pool's decisions and a sample every 5 minutes, for /admin/system.
// The orchestrator writes them and keeps 30 days. Counts and codes only.
export const poolLog = pgTable(
	'pool_log',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		at: ts('at').notNull().defaultNow(),
		size: text('size').notNull(),
		// create | refuse | extend | rebuild | delete | target | sample
		action: text('action').notNull(),
		// A fixed code, e.g. below_target, paid_hour_ending, boot_failed. Empty for a sample.
		reason: text('reason').notNull().default(''),
		// The pool before the action.
		idle: integer('idle').notNull(),
		busy: integer('busy').notNull(),
		target: integer('target').notNull(),
		// Expected lab starts per hour for this hour of the week.
		lambda: real('lambda').notNull(),
		reserved: integer('reserved').notNull(),
		minPool: integer('min_pool').notNull()
	},
	(t) => [index('pool_log_at').on(t.at)]
);
