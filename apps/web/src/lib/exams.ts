// Practice exams (ADR 0012): definitions and the pure rules for drawing, time and
// score. Shared by the server and the pages, unit tested in exams.test.ts.

export type ExamDef = {
	id: string;
	title: string;
	summary: string;
	/** Every exercise of the courses on this track joins the pool. */
	track: string;
	/** What the pool is called on the page. */
	source: string;
	tasks: number;
	minutes: number;
	/** Percent needed to pass. */
	passMark: number;
	/** Exercises left out of the pool. Every pair left in must not collide (see the ADR). */
	exclude: string[];
	/** Footprint keys (exams.test.ts) a reviewer found safe to share in this pool. */
	shared?: string[];
};

export const exams: ExamDef[] = [
	{
		id: 'kubernetes',
		title: 'Kubernetes practice exam',
		summary: 'Ten tasks from Kubernetes basics on your own cluster, against the clock.',
		track: 'ckad',
		source: 'Kubernetes basics',
		tasks: 10,
		minutes: 60,
		passMark: 66,
		exclude: [
			// One command each, too small for an exam task.
			'kubernetes-basics/introduction/get-kubectl-version',
			'kubernetes-basics/introduction/get-clusterinfo',
			'kubernetes-basics/introduction/get-pod-info',
			'kubernetes-basics/introduction/create-namespace',
			'kubernetes-basics/introduction/delete-namespace',
			'kubernetes-basics/networking/get-service',
			// Counts every CRD in the cluster, so any task that adds one would break it.
			'kubernetes-basics/optional/list-crds'
		]
	},
	{
		id: 'kubernetes-security',
		title: 'Kubernetes security practice exam',
		summary: 'Ten tasks from Kubernetes security on your own cluster, against the clock.',
		track: 'cks',
		source: 'Kubernetes security',
		tasks: 10,
		minutes: 90,
		passMark: 67,
		exclude: [],
		// Each task names its own ClusterRoleBindings from its params and only binds
		// built-in ClusterRoles (view, edit, cluster-admin).
		shared: ['cluster-wide clusterrole', 'cluster-wide clusterrolebinding']
	},
	{
		id: 'cluster-administration',
		title: 'Cluster administration practice exam',
		summary:
			'Eight tasks from Kubernetes advanced and Cluster administration on your own cluster, against the clock.',
		track: 'cka',
		source: 'Kubernetes advanced and Cluster administration',
		tasks: 8,
		minutes: 100,
		passMark: 66,
		exclude: [
			// Cordons or taints the only node, so no other task could start its pods.
			'kubernetes-advanced/cluster-troubleshooting/node-problems',
			// Breaks CoreDNS in kube-system, which every other task depends on.
			'kubernetes-advanced/cluster-troubleshooting/cluster-dns',
			// Changes the default StorageClass that other tasks' claims rely on.
			'kubernetes-advanced/storage-classes/default-storage-class',
			// A long puzzle that also creates PersistentVolumes.
			'kubernetes-advanced/pro/cluster-management-and-troubleshooting',
			// Installs a CSI driver for the whole cluster and resets StorageClasses by name.
			'cluster-administration/node-runtime/csi-driver'
		],
		// The tasks bind the built-in ClusterRoles view and edit and create none. In
		// kube-system, the etcd task adds its own static pod and the Gateway task
		// configures Traefik: different objects.
		shared: ['cluster-wide clusterrole', 'namespace kube-system']
	}
];

export const examById = (id: string) => exams.find((e) => e.id === id);

type Courses = { track?: string; exercises: { id: string }[] }[];

/** Exercise ids the exam draws from, sorted so a seed always picks the same tasks. */
export const examPool = (def: ExamDef, courses: Courses) =>
	courses
		.filter((c) => c.track === def.track)
		.flatMap((c) => c.exercises.map((e) => e.id))
		.filter((id) => !def.exclude.includes(id))
		.sort();

/** mulberry32: a small seeded generator, numbers in [0, 1). */
export function rng(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A seed that fits a Postgres integer. */
export const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/** n distinct ids from the pool in an order fixed by the seed (a partial Fisher-Yates shuffle). */
export function draw(pool: string[], n: number, seed: number) {
	const xs = [...pool].sort();
	const next = rng(seed);
	const k = Math.min(n, xs.length);
	for (let i = 0; i < k; i++) {
		const j = i + Math.floor(next() * (xs.length - i));
		[xs[i], xs[j]] = [xs[j], xs[i]];
	}
	return xs.slice(0, k);
}

/**
 * Checks that reach the server this long after the deadline still count. The browser
 * runs the checks of every task one by one when the time runs out, so this covers
 * the network and about ten check runs.
 */
export const GRACE_MS = 2 * 60_000;

/**
 * running: work and checks count. grace: the time is up, checks that arrive now
 * still count. over: the server settles the attempt with what it has. done: settled.
 */
export type Phase = 'running' | 'grace' | 'over' | 'done';

export function phase(a: { state: string; deadlineAt: Date }, now = Date.now()): Phase {
	if (a.state !== 'active') return 'done';
	const d = a.deadlineAt.getTime();
	if (now < d) return 'running';
	return now <= d + GRACE_MS ? 'grace' : 'over';
}

/**
 * Checks passed for one task. A guard (`guard: true`) passes before the learner
 * starts, so it counts only once another check passes: a blank task scores 0.
 */
export function taskScore(results: { id: string; passed: boolean }[], guards: string[]) {
	const passed = results.filter((r) => r.passed);
	const solved = passed.some((r) => !guards.includes(r.id));
	return { checksPassed: solved ? passed.length : 0, checksTotal: results.length };
}

/** Percent, rounded down. Each task weighs the same and scores the share of its checks that pass. */
export function score(tasks: { checksPassed: number; checksTotal: number }[]) {
	if (!tasks.length) return 0;
	const sum = tasks.reduce(
		(s, t) => s + (t.checksTotal ? Math.min(t.checksPassed, t.checksTotal) / t.checksTotal : 0),
		0
	);
	return Math.floor((sum / tasks.length) * 100 + 1e-9);
}

/** 3_599_000 → "59:59". Never negative. */
export function clock(ms: number) {
	const s = Math.max(0, Math.ceil(ms / 1000));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Minutes left at which the countdown speaks to screen readers. */
export const MARKS = [30, 15, 10, 5, 1];

/** The mark just crossed when the time left went from `before` to `after` ms, if any. */
export function crossedMark(before: number, after: number) {
	return MARKS.find((m) => before > m * 60_000 && after <= m * 60_000) ?? null;
}
