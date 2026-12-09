// /admin/system: is everything OK right now? States and counts only, no learner data.
// Sources: Postgres, the orchestrator's status row (it serves no API) and the
// gateway's internal API. Only a red or yellow row explains itself.
import { sql } from 'drizzle-orm';
import { LAB_GATEWAY_API, LAB_INTERNAL_TOKEN } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { FAILED_24H, labCap } from '#lib/server/admin.ts';

export type Level = 'ok' | 'warn' | 'bad' | 'off';
export type Check = {
	name: string;
	level: Level;
	value: string;
	/** What a yellow or red state means and what to do. */
	detail?: string;
	/** Heading anchor in docs/runbooks/platform.md. */
	runbook: string;
	more?: { href: string; label: string };
};

/** Written by the orchestrator (services/lab/internal/orchestrator/status.go). */
type OrchStatus = {
	firewallOk: boolean;
	paused: boolean;
	targets: Record<string, number>;
	sweep: {
		at: string;
		listFailed: boolean;
		servers: number;
		orphans: number;
		deleted: number;
		/** Orphans the sweeper left on purpose: this database never had a VM row for them. */
		refused?: number;
		missing: number;
		/** A database lookup failed during the sweep: the counts are incomplete. */
		partial?: boolean;
	} | null;
};

/** A row this page cannot read counts as no status, so the other checks still show. */
function parseStatus(raw: string | null): OrchStatus | null {
	try {
		const o = JSON.parse(raw ?? 'null');
		if (!o || typeof o.targets !== 'object' || !o.targets) return null;
		if (o.sweep && typeof o.sweep.servers !== 'number') o.sweep = null; // from another version
		return o;
	} catch {
		return null;
	}
}

const STALE_S = 180; // the orchestrator writes every 60 s
const fleet = { href: '/admin/fleet', label: 'Open Fleet' };

const mins = (s: number) =>
	s < 90
		? `${Math.round(s)} s`
		: s < 5400
			? `${Math.round(s / 60)} min`
			: `${Math.round(s / 3600)} h`;
const mb = (b: number) => (b < 1e9 ? `${Math.round(b / 1e6)} MB` : `${(b / 1e9).toFixed(1)} GB`);

async function gateway(path: string) {
	const r = await fetch(`${LAB_GATEWAY_API}${path}`, {
		headers: { authorization: `Bearer ${LAB_INTERNAL_TOKEN}` },
		signal: AbortSignal.timeout(3000)
	});
	if (!r.ok) throw new Error(`${r.status}`);
	return r;
}

type DbRow = {
	orch: string | null;
	orchAge: number | null;
	archiveMode: string;
	archivedAge: number | null;
	archiveFailing: boolean;
	dbBytes: number;
	failed: number;
	failedAge: number | null;
	failedCurrent: boolean;
	stuck: number;
	bootFailed: number;
	startFailed: number;
	stopping: number;
};
type VmRow = { size: string; warm: number; starting: number; total: number };

export async function systemChecks(): Promise<Check[]> {
	const [dbr, vmr, readyr, healthr, agentsr] = await Promise.allSettled([
		db.execute<DbRow>(sql`select
			(select value from setting where key = 'orchestrator_status') as orch,
			(select extract(epoch from now() - updated_at)::float8 from setting where key = 'orchestrator_status') as "orchAge",
			current_setting('archive_mode') as "archiveMode",
			(select extract(epoch from now() - last_archived_time)::float8 from pg_stat_archiver) as "archivedAge",
			(select coalesce(last_failed_time > coalesce(last_archived_time, '-infinity'), false) from pg_stat_archiver) as "archiveFailing",
			pg_database_size(current_database())::float8 as "dbBytes",
			f.n as failed, f.age as "failedAge", f.current as "failedCurrent",
			(select count(*) from vm where state = 'deleting' and updated_at < now() - interval '10 minutes')::int as stuck,
			-- The orchestrator's lab alerts (services/lab/internal/orchestrator/alert.go): same queries, same thresholds.
			(select count(*) from pool_log where action = 'delete' and reason in ('boot_failed', 'rebuild_failed') and at > now() - interval '30 minutes')::int as "bootFailed",
			(select count(distinct user_id) from environment where error in ('did not start in time', 'cluster did not start')
				and coalesce(stopped_at, updated_at) > now() - interval '30 minutes')::int as "startFailed",
			(select count(*) from environment where state = 'stopping' and updated_at < now() - interval '30 minutes')::int as stopping
			from ${FAILED_24H} f`),
		db.execute<VmRow>(sql`select size,
			count(*) filter (where state = 'ready' and env_id is null)::int as warm,
			count(*) filter (where state in ('creating', 'booting', 'rebuilding') and env_id is null)::int as starting,
			count(*)::int as total
			from vm where state <> 'deleted' group by size order by size`),
		db.execute<{ id: string }>(
			sql`select id from vm where state = 'ready' and ready_at < now() - interval '2 minutes'`
		),
		gateway('/healthz'),
		gateway('/internal/agents').then((r) => r.json() as Promise<string[]>)
	]);
	const checks: Check[] = [];

	// Gateway and the agents of ready VMs. They need no database row, so they show when Postgres fails too.
	const gatewayChecks = () => {
		if (healthr.status === 'rejected') {
			checks.push({
				name: 'Gateway',
				level: 'bad',
				value: 'Not reachable',
				detail: 'Terminals and checks fail: look at its pod and logs.',
				runbook: 'gateway'
			});
		} else {
			checks.push({ name: 'Gateway', level: 'ok', value: 'Healthy', runbook: 'gateway' });
		}
		if (readyr.status === 'fulfilled' && agentsr.status === 'fulfilled') {
			const online = new Set(agentsr.value);
			const ready = readyr.value.map((r) => r.id);
			const off = ready.filter((id) => !online.has(id)).length;
			checks.push({
				name: 'Agent connections',
				level: off === 0 ? 'ok' : off === ready.length ? 'bad' : 'warn',
				value: `${ready.length - off} of ${ready.length} connected`,
				detail: !off
					? undefined
					: off === ready.length
						? 'VMs cannot reach the gateway: check its DNS, certificate and the learner firewall.'
						: 'Learners on those VMs get no terminal, and the reaper replaces warm ones.',
				runbook: 'agent-connections'
			});
		}
	};

	if (dbr.status === 'rejected') {
		checks.push({
			name: 'Postgres',
			level: 'bad',
			value: 'Query failed',
			detail: 'Look at the database pod and its logs.',
			runbook: 'postgres'
		});
		gatewayChecks();
		return checks;
	}
	const d = dbr.value[0];
	checks.push({
		name: 'Postgres',
		level: 'ok',
		value: `Up, ${mb(d.dbBytes)}`,
		runbook: 'postgres'
	});

	// WAL archiving. archive_mode is off on the local and kind databases.
	if (d.archiveMode === 'off') {
		checks.push({
			name: 'WAL archiving',
			level: 'off',
			value: 'Off in this environment',
			runbook: 'wal-archiving'
		});
	} else if (d.archiveFailing) {
		checks.push({
			name: 'WAL archiving',
			level: 'bad',
			value: 'Last attempt failed',
			detail: 'A wrong or rotated storage key is the usual cause.',
			runbook: 'wal-archiving'
		});
	} else if (d.archivedAge === null || d.archivedAge > 1800) {
		checks.push({
			name: 'WAL archiving',
			level: 'warn',
			value:
				d.archivedAge === null
					? 'Nothing archived yet'
					: `Archived ${mins(d.archivedAge)} ago`,
			detail: 'Postgres archives at least every 5 minutes while anything writes.',
			runbook: 'wal-archiving'
		});
	} else {
		checks.push({
			name: 'WAL archiving',
			level: 'ok',
			value: `Archived ${mins(d.archivedAge)} ago`,
			runbook: 'wal-archiving'
		});
	}

	// Orchestrator heartbeat and what it reports.
	const o = parseStatus(d.orch);
	if (!o || d.orchAge === null) {
		checks.push({
			name: 'Orchestrator',
			level: 'bad',
			value: 'No status',
			detail: 'It never ran against this database, or runs an older version.',
			runbook: 'orchestrator'
		});
	} else if (d.orchAge > STALE_S) {
		checks.push({
			name: 'Orchestrator',
			level: 'bad',
			value: `Last seen ${mins(d.orchAge)} ago`,
			detail: 'It is down or stuck: look at its pod and logs.',
			runbook: 'orchestrator'
		});
	} else {
		checks.push({
			name: 'Orchestrator',
			level: 'ok',
			value: 'Running',
			runbook: 'orchestrator'
		});
	}
	if (o) {
		checks.push(
			o.firewallOk
				? {
						name: 'Learner firewall',
						level: 'ok',
						value: 'Rules confirmed',
						runbook: 'learner-firewall'
					}
				: {
						name: 'Learner firewall',
						level: 'bad',
						value: 'Not confirmed',
						detail: 'No VM starts until the orchestrator can write the rules: check the provider token.',
						runbook: 'learner-firewall'
					},
			o.paused
				? {
						name: 'New labs',
						level: 'warn',
						value: 'Paused',
						detail: 'Learners cannot start labs until you resume on Overview.',
						runbook: 'new-labs',
						more: { href: '/admin', label: 'Open Overview' }
					}
				: { name: 'New labs', level: 'ok', value: 'Open', runbook: 'new-labs' }
		);
	}

	gatewayChecks();

	// Learner VMs against the cap and the pool target.
	if (vmr.status === 'fulfilled') {
		const rows = vmr.value;
		const total = rows.reduce((n, r) => n + r.total, 0);
		const cap = labCap();
		const notes = [
			total >= cap &&
				'Learners wait when no warm VM is left: raise LAB_MAX_VMS if this happens often.',
			d.stuck > 0 &&
				'A stuck delete keeps costing money: look for delete errors in the orchestrator log.'
		].filter(Boolean);
		checks.push({
			name: 'Learner VMs',
			level: notes.length ? 'warn' : 'ok',
			value: `${total} VMs, ${total > cap ? `${total - cap} over the cap of ${cap}` : `cap ${cap}`}${d.stuck ? `, ${d.stuck} stuck deleting` : ''}`,
			detail: notes.join(' ') || undefined,
			runbook: 'learner-vms',
			more: fleet
		});
		if (o) {
			const pools = Object.entries(o.targets)
				.filter(([, t]) => t > 0)
				.map(([size, t]) => ({ size, t, r: rows.find((r) => r.size === size) }));
			// The orchestrator starts a VM within seconds of a claim. Below target with nothing
			// starting, its fill stopped: the VM cap, provider errors or a full location.
			const stopped =
				!o.paused && pools.some(({ t, r }) => (r?.warm ?? 0) + (r?.starting ?? 0) < t);
			checks.push({
				name: 'Warm pool',
				level: stopped ? 'warn' : 'ok',
				value: pools.length
					? pools.map(({ size, t, r }) => `${size} ${r?.warm ?? 0} of ${t}`).join(', ')
					: 'No target',
				detail: stopped
					? 'Nothing starts to refill it: Pool decisions below name the cause.'
					: undefined,
				runbook: 'warm-pool',
				more: fleet
			});
		}
	}

	// ponytail: the orchestrator's fourth alert, failed provider calls, lives in its memory
	// and stays out of here until it writes it to its status row.
	checks.push(
		d.bootFailed >= 2
			? {
					name: 'Lab VM boots',
					level: 'bad',
					value: `${d.bootFailed} VMs never ready in 30 min`,
					detail: 'Pause new labs on Overview: each failed boot costs a paid hour.',
					runbook: 'lab-alerts',
					more: fleet
				}
			: {
					name: 'Lab VM boots',
					level: d.bootFailed ? 'warn' : 'ok',
					value: d.bootFailed ? '1 VM never ready in 30 min' : 'None stuck',
					runbook: 'lab-alerts'
				},
		d.stopping >= 1
			? {
					name: 'Stopping labs',
					level: 'bad',
					value: `${d.stopping} stuck over 30 min`,
					detail: 'Look for archive or recycle errors in the orchestrator log.',
					runbook: 'lab-alerts',
					more: fleet
				}
			: { name: 'Stopping labs', level: 'ok', value: 'None stuck', runbook: 'lab-alerts' }
	);
	// Yellow only while current (FAILED_24H): the count alone nagged for a day after a fix.
	checks.push(
		d.startFailed >= 3
			? {
					name: 'Failed lab starts',
					level: 'bad',
					value: `${d.startFailed} learners in 30 min`,
					detail: 'Check Lab VM boots first, then Gateway and Agent connections.',
					runbook: 'lab-alerts',
					more: fleet
				}
			: d.failedCurrent
				? {
						name: 'Failed lab starts',
						level: 'warn',
						value: `${d.failed} in 24 hours, the last ${mins(d.failedAge ?? 0)} ago`,
						detail: `${(d.failedAge ?? 0) < 3600 ? 'These learners got no lab' : 'No lab has started since'}: Fleet lists the errors.`,
						runbook: 'failed-lab-starts',
						more: fleet
					}
				: {
						name: 'Failed lab starts',
						level: 'ok',
						value: d.failed ? `None for ${mins(d.failedAge ?? 0)}` : 'None in 24 hours',
						runbook: 'failed-lab-starts'
					}
	);

	// Provider servers against VM rows, from the orchestrator's last sweep (every 5 minutes).
	const s = o?.sweep;
	if (o) {
		const c: Check = !s
			? {
					name: 'Servers and rows',
					level: 'off',
					value: 'No sweep yet',
					runbook: 'servers-and-rows'
				}
			: s.listFailed
				? {
						name: 'Servers and rows',
						level: 'bad',
						value: 'Provider list failed',
						detail: 'Check the provider token and the provider status page.',
						runbook: 'servers-and-rows'
					}
				: s.orphans > s.deleted
					? {
							name: 'Servers and rows',
							level: 'bad',
							value: `${s.orphans - s.deleted} orphan${s.orphans - s.deleted === 1 ? '' : 's'} not deleted`,
							detail: s.refused
								? `The sweeper left ${s.refused} on purpose: this database never had a row for them.`
								: 'Look for delete errors in the orchestrator log.',
							runbook: 'servers-and-rows'
						}
					: s.partial
						? {
								name: 'Servers and rows',
								level: 'warn',
								value: 'Last sweep stopped early',
								detail: 'Look for "sweep stopped" in the orchestrator log.',
								runbook: 'servers-and-rows'
							}
						: s.deleted > 0 || s.missing > 0
							? {
									name: 'Servers and rows',
									level: 'warn',
									value: `${s.deleted} orphan${s.deleted === 1 ? '' : 's'} deleted, ${s.missing} row${s.missing === 1 ? '' : 's'} without a server`,
									detail: 'Find out which row was lost, or who deleted a server outside KubeLab.',
									runbook: 'servers-and-rows'
								}
							: {
									name: 'Servers and rows',
									level: 'ok',
									value: `${s.servers}, all matched`,
									runbook: 'servers-and-rows'
								};
		checks.push(c);
	}
	return checks;
}
