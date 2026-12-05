// Load test: `make load-test` (docs/runbooks/platform.md, "Load test").
//
// Web VUs sign in as seeded learners (load-<vu>@example.test) and loop like a
// learner reading: dashboard, an exercise page, /api/env polls.
// Lab VUs (LAB_VUS, default 0) each start a lab, wait until it is ready, run
// the exercise's checks a few times and stop the lab. They need an orchestrator
// and a gateway with the docker driver, against a database no other
// orchestrator uses.
//
// Options (k6 -e or environment): BASE_URL, ORIGIN (when BASE_URL is not the
// app's ORIGIN), VUS, DURATION, LAB_VUS, CHECKS, EXERCISE, DEMO_PASSWORD.
import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://localhost:5173';
const ORIGIN = __ENV.ORIGIN || BASE;
const VUS = Number(__ENV.VUS || 20);
const LAB_VUS = Number(__ENV.LAB_VUS || 0);
const CHECKS = Number(__ENV.CHECKS || 3);
const EXERCISE = __ENV.EXERCISE || 'kubernetes-basics/introduction/get-kubectl-version';
// The seed's development default (apps/web/scripts/seed.ts). Never logged.
const PASSWORD = __ENV.DEMO_PASSWORD || 'kubelab-demo-pass';

const labReady = new Trend('lab_ready', true);
const labFailed = new Counter('lab_failed');

const scenarios = {
	web: {
		executor: 'constant-vus',
		vus: VUS,
		duration: __ENV.DURATION || '2m',
		exec: 'web'
	}
};
if (LAB_VUS > 0) {
	scenarios.lab = {
		executor: 'per-vu-iterations',
		vus: LAB_VUS,
		iterations: 1,
		maxDuration: '15m',
		exec: 'lab'
	};
}

// The thresholds put a p95 per request type in the summary. The limits are
// generous: the run reports numbers, it does not gate anything.
const p95 = (ms) => [`p(95)<${ms}`];
export const options = {
	scenarios,
	noCookiesReset: true, // a learner stays signed in across iterations
	summaryTrendStats: ['avg', 'med', 'p(95)', 'max'],
	thresholds: {
		http_req_failed: ['rate<0.01'],
		checks: ['rate>0.99'],
		'http_req_duration{name:sign_in}': p95(3000),
		'http_req_duration{name:dashboard}': p95(2000),
		'http_req_duration{name:exercise}': p95(2000),
		'http_req_duration{name:env}': p95(1000),
		...(LAB_VUS > 0 && {
			'http_req_duration{name:env_start}': p95(2000),
			'http_req_duration{name:check}': p95(10000),
			lab_ready: ['p(95)<600000'],
			lab_failed: ['count<1']
		})
	}
};

const json = { 'Content-Type': 'application/json', Origin: ORIGIN };
let signedIn = false;

function signIn() {
	if (signedIn) return;
	// One address per learner, as behind Traefik in production. Better Auth
	// allows 3 sign-ins per 10 s per address. TEST-NET-2, never routed.
	const xff = `198.51.100.${(__VU % 254) + 1}`;
	const r = http.post(
		`${BASE}/api/auth/sign-in/email`,
		JSON.stringify({
			email: `load-${__VU}@example.test`,
			password: PASSWORD
		}),
		{
			headers: { ...json, 'X-Forwarded-For': xff },
			tags: { name: 'sign_in' }
		}
	);
	if (!check(r, { 'signed in': (x) => x.status === 200 })) {
		fail(`VU ${__VU}: sign-in returned ${r.status}. Seed load learners: SEED_LEARNERS=<n>`);
	}
	signedIn = true;
}

const page = (r) => r.status === 200 && !r.url.includes('/login');

export function web() {
	signIn();
	check(http.get(`${BASE}/app`, { tags: { name: 'dashboard' } }), {
		dashboard: page
	});
	sleep(1);
	check(
		http.get(`${BASE}/app/learn/${EXERCISE}`, {
			tags: { name: 'exercise' }
		}),
		{
			'exercise page': page
		}
	);
	// The page polls every 1.5 s while the lab changes state.
	for (let i = 0; i < 5; i++) {
		check(http.get(`${BASE}/api/env`, { tags: { name: 'env' } }), {
			'env status': (r) => r.status === 200
		});
		sleep(1.5);
	}
	sleep(2);
}

export function lab() {
	signIn();
	const t0 = Date.now();
	let r = http.post(`${BASE}/api/env`, JSON.stringify({ size: 'small' }), {
		headers: json,
		tags: { name: 'env_start' }
	});
	if (!check(r, { 'lab requested': (x) => x.status === 200 })) return labFailed.add(1);
	let state = r.json('env.state');
	while (state && state !== 'ready' && Date.now() - t0 < 12 * 60_000) {
		sleep(1.5);
		r = http.get(`${BASE}/api/env`, { tags: { name: 'env' } });
		state = r.status === 200 ? r.json('env.state') : state;
	}
	if (!check(state, { 'lab ready': (s) => s === 'ready' })) return labFailed.add(1);
	labReady.add(Date.now() - t0);

	r = http.post(`${BASE}/api/exercise/start`, JSON.stringify({ id: EXERCISE }), {
		headers: json,
		tags: { name: 'exercise_start' }
	});
	check(r, { 'exercise prepared': (x) => x.status === 200 });
	for (let i = 0; i < CHECKS; i++) {
		r = http.post(`${BASE}/api/exercise/check`, JSON.stringify({ id: EXERCISE }), {
			headers: json,
			tags: { name: 'check' }
		});
		check(r, {
			'checks ran': (x) => x.status === 200 && x.json('total') > 0
		});
		sleep(5);
	}
	check(
		http.del(`${BASE}/api/env`, null, {
			headers: json,
			tags: { name: 'env_stop' }
		}),
		{
			'lab stopped': (x) => x.status === 200
		}
	);
}
