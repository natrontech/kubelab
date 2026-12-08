// Task format v3 (ADR 0005): a verifiable core (params, setup, checks, solution)
// with a text layer on top. Pure, no SvelteKit imports: content scripts use it too.
import { createHash } from 'node:crypto';
import { z } from 'zod';

// A parameter value goes into shell scripts and manifests: keep it to a safe alphabet.
const value = z
	.string()
	.regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, 'letters, digits, . _ - only')
	.refine((v) => !/^KUBELAB_/.test(v), 'KUBELAB_ is reserved for heredoc tags');
const param = z.union([
	z.object({ pick: z.array(value).min(1) }).strict(),
	z
		.object({ int: z.tuple([z.number().int().min(0), z.number().int().min(0)]) })
		.strict()
		.refine((p) => p.int[0] <= p.int[1], 'int: [min, max] with min <= max')
]);
// A safe value, or one made of {{params}}.
const templated = z
	.string()
	.regex(
		/^([A-Za-z0-9._-]|\{\{\s*[a-z][a-zA-Z0-9]*\s*\}\})+$/,
		'letters, digits, . _ - and {{params}} only'
	);

const duration = z.string().regex(/^\d+(ms|s|m)$/, 'a duration like 30s');
const check = z
	.object({
		id: z.string().regex(/^[a-z0-9-]+$/),
		title: z.string().min(1),
		k8s: z
			.object({
				kind: z.string().min(1),
				name: z.string().optional(),
				namespace: z.string().optional(),
				selector: z.string().optional()
			})
			.strict()
			.optional(),
		file: z
			.object({ path: z.string().min(1) })
			.strict()
			.optional(),
		http: z
			.object({
				url: z.string().optional(),
				service: z.string().optional(),
				namespace: z.string().optional(),
				port: z
					.union([
						z.number().int().min(1).max(65535),
						z
							.string()
							.regex(
								/^\{\{\s*[a-z][a-zA-Z0-9]*\s*\}\}$/,
								'port is a number or one {{param}}'
							)
					])
					.optional(),
				path: z.string().optional(),
				/** Sent as the Host header, for Ingress and Gateway routes by host name. */
				host: templated.optional()
			})
			.strict()
			.optional(),
		command: z
			.object({ run: z.string().min(1) })
			.strict()
			.optional(),
		script: z.string().optional(),
		expect: z.string().optional(),
		fail: z.string().optional(),
		within: duration.optional(),
		// Passes before the learner starts and proves they broke nothing ("the other
		// Deployments still run"). Exams count it only once another check passes.
		guard: z.boolean().optional()
	})
	.strict()
	.refine(
		(c) => [c.k8s, c.file, c.http, c.command, c.script].filter(Boolean).length === 1,
		'a check has exactly one of k8s, file, http, command, script'
	);

export const taskSchema = z
	.object({
		version: z.number().int().min(1),
		title: z.string().min(1),
		difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
		minutes: z.number().int().min(1),
		xp: z.number().int().min(1),
		topology: z.enum(['k3s', 'linux']).default('k3s'),
		// Needs the VM's kernel or systemd (AppArmor, kube-bench): content tests
		// in the docker driver skip it (ADR 0016). Learners always get a VM.
		vm: z.boolean().default(false),
		objectives: z.array(z.string().min(1)).min(1),
		concepts: z.array(z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)*$/)).min(1),
		params: z.record(z.string().regex(/^[a-z][a-zA-Z0-9]*$/), param).default({}),
		// Owned namespaces: setup deletes and recreates them, so leftovers never matter.
		namespaces: z.array(templated).default([]),
		setup: z
			.object({
				fixtures: z
					.array(
						z.object({
							name: z.string(),
							with: z.record(z.string(), z.union([templated, z.number()])).default({})
						})
					)
					.default([]),
				manifests: z.string().optional(),
				script: z.string().optional()
			})
			.strict()
			.default({ fixtures: [] }),
		checks: z
			.array(check)
			.min(1)
			.refine((cs) => cs.some((c) => !c.guard), 'at least one check is no guard'),
		hints: z.array(z.string().min(1)).default([]),
		solution: z.object({ run: z.string().min(1) }).strict()
	})
	.strict();

export type Task = z.infer<typeof taskSchema>;
export type TaskCheck = Task['checks'][number];
export type Params = Record<string, string | number>;

/** Same seed, id and version give the same values, every time. */
export function renderParams(task: Task, id: string, seed: string): Params {
	let h = createHash('sha256').update(`${seed}\0${id}\0${task.version}`).digest().readUInt32LE(0);
	const next = () => {
		// mulberry32
		h = (h + 0x6d2b79f5) | 0;
		let t = Math.imul(h ^ (h >>> 15), 1 | h);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const out: Params = {};
	for (const [k, p] of Object.entries(task.params))
		out[k] =
			'pick' in p
				? p.pick[Math.floor(next() * p.pick.length)]
				: p.int[0] + Math.floor(next() * (p.int[1] - p.int[0] + 1));
	return out;
}

/** {{name}} from params; other placeholders (object paths for `lab check`) stay. */
export const fill = (s: string, params: Params) =>
	s.replace(/\{\{\s*([a-zA-Z][a-zA-Z0-9]*)\s*\}\}/g, (m, k) =>
		k in params ? String(params[k]) : m
	);

/** A DNS-label-safe value for the namespace label. */
const label = (id: string) =>
	id
		.replace(/[^A-Za-z0-9.-]+/g, '.')
		.slice(-63)
		.replace(/^[^A-Za-z0-9]+/, '');

function heredoc(cmd: string, body: string, tag: string) {
	if (body.split('\n').includes(tag)) throw new Error(`a line equals ${tag}`);
	return `${cmd} <<'${tag}'\n${body.replace(/\n?$/, '\n')}${tag}\n`;
}

/** Text from the VM goes into jsonb: no NUL, no lone surrogate. */
export const clean = (s: string) => s.replace(/\0/g, '').toWellFormed();

/** A rendered owned namespace: a DNS label, never a system namespace. */
export const badNamespace = (ns: string) =>
	!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(ns) || ns === 'default' || ns.startsWith('kube-');

/** One bash script: reset owned namespaces, apply fixtures and manifests, run the setup script. */
export function setupScript(
	task: Task,
	id: string,
	params: Params,
	fixture: (name: string) => string
) {
	let s = 'set -euo pipefail\n';
	const nss = task.namespaces.map((n) => fill(n, params));
	const bad = nss.find(badNamespace);
	if (bad !== undefined) throw new Error(`namespace ${bad} is not allowed`);
	if (nss.length) {
		const list = nss.join(' ');
		// Force-deleting pods keeps a reset fast; finalizers get the full timeout.
		s += `for ns in ${list}; do kubectl delete namespace "$ns" --ignore-not-found --wait=false >/dev/null; kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true; done\n`;
		s += `for ns in ${list}; do kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true; kubectl create namespace "$ns" >/dev/null; kubectl label namespace "$ns" kubelab.ch/task=${label(id)} >/dev/null; done\n`;
	}
	const docs = [
		...task.setup.fixtures.map((f) => {
			const w: Params = { ...params };
			for (const [k, v] of Object.entries(f.with)) w[k] = fill(String(v), params);
			return fill(fixture(f.name), w);
		}),
		...(task.setup.manifests ? [fill(task.setup.manifests, params)] : [])
	];
	if (docs.length)
		s += heredoc('kubectl apply -f - >/dev/null', docs.join('\n---\n'), 'KUBELAB_MANIFESTS');
	if (task.setup.script) s += fill(task.setup.script, params).replace(/\n?$/, '\n');
	return s;
}

/**
 * The lab remembers the exercise set up last. It lives in /root, which a saved lab
 * keeps with the cluster (orchestrator archiveScript), so a restored lab keeps its work.
 * Ids are catalog ids: lowercase letters, digits, dashes and slashes.
 */
export const SETUP_MARK = '/root/.cache/kubelab/exercise';
// Ids go into single quotes below. Packs from other repositories name their own directories.
const safeId = /^[a-z0-9][a-z0-9/-]*$/;
const shellSafe = (id: string) => {
	if (!safeId.test(id)) throw new Error(`Exercise id ${JSON.stringify(id)} is not shell-safe.`);
	return id;
};
/** Ends the script when the lab already holds this exercise. */
const keepIfSetUp = (id: string) =>
	`[ "$(cat ${SETUP_MARK} 2>/dev/null)" = '${shellSafe(id)}' ] && exit 0\n`;
/** Ends the script when the lab holds one of these exercises, and prints which. */
const keepIfHolds = (ids: string[]) => {
	const held = ids.filter((id) => safeId.test(id)).map((id) => `'${id}'`);
	return held.length
		? `case "$(cat ${SETUP_MARK} 2>/dev/null)" in ${held.join('|')}) cat ${SETUP_MARK}; exit 0 ;; esac\n`
		: '';
};
/** Any setup changes the cluster: the mark goes first and comes back on success. */
export const forgetSetUp = `rm -f ${SETUP_MARK}\n`;
const markSetUp = (id: string) =>
	`mkdir -p "$(dirname ${SETUP_MARK})" && printf '%s' '${shellSafe(id)}' > ${SETUP_MARK}\n`;

/**
 * Deletes the namespaces of every other exercise, so a long-lived lab does not
 * keep 60 exercises' workloads running on one vCPU. Opening an exercise runs
 * its setup again anyway. Exams never call it: their tasks share one cluster.
 */
export const cleanupOthers = (id: string) =>
	`kubectl delete namespace -l 'kubelab.ch/task,kubelab.ch/task!=${label(id)}' --wait=false >/dev/null 2>&1 || true\n`;

/**
 * The script that opens an exercise in the lab: `setup` between the cleanup and the mark.
 * Without `fresh` the lab stays as it is when it holds this exercise already, or one of
 * `unsolved`: the cleanup would delete that exercise's work, so the script prints its id
 * and the learner decides.
 */
export const startScript = (id: string, setup: string, fresh = false, unsolved: string[] = []) =>
	(fresh ? '' : keepIfSetUp(id) + keepIfHolds(unsolved)) +
	forgetSetUp +
	cleanupOthers(id) +
	setup +
	markSetUp(id);

/** The JSON spec `lab check` reads. CEL gets params as variables, never by substitution. */
export function checkSpec(task: Task, params: Params, wait = false) {
	const r = (s?: string) => (s === undefined ? undefined : fill(s, params));
	const obj = <T extends object>(o?: T) =>
		o &&
		(Object.fromEntries(
			Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? r(v) : v])
		) as T);
	const port = (p?: number | string) => {
		if (p === undefined) return undefined;
		const n = Number(r(String(p)));
		if (!Number.isInteger(n) || n < 1 || n > 65535)
			throw new Error(`http port ${p} renders to ${n}, not a port`);
		return n;
	};
	return {
		params,
		wait,
		checks: task.checks.map((c) => ({
			id: c.id,
			k8s: obj(c.k8s),
			file: obj(c.file),
			http: c.http && { ...obj(c.http), port: port(c.http.port) },
			command: obj(c.command),
			script: r(c.script),
			expect: c.expect,
			fail: r(c.fail),
			within: c.within
		}))
	};
}

/** The bash that runs `lab check` with the spec on stdin. */
export const checkScript = (spec: ReturnType<typeof checkSpec>) =>
	heredoc('lab check', JSON.stringify(spec), 'KUBELAB_SPEC');

export type CheckOutput = { id: string; passed: boolean; message?: string };

/** Parses `lab check` output. Null when there is none to parse: the run itself failed. */
export function parseCheckOutput(task: Task, stdout: string): CheckOutput[] | null {
	try {
		// Output of the learner's VM: hostile. Keep ids, booleans and short text only.
		const res = JSON.parse(stdout.trim().split('\n').pop() ?? '') as CheckOutput[];
		if (Array.isArray(res) && res.length === task.checks.length)
			return task.checks.map((c, i) => ({
				id: c.id,
				passed: res[i]?.passed === true,
				message:
					typeof res[i]?.message === 'string'
						? clean(res[i].message!.slice(0, 500))
						: undefined
			}));
	} catch {
		// fall through
	}
	return null;
}
