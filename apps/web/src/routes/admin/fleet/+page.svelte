<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { CircleAlert, CircleCheck, MonitorOff, OctagonX, Server } from '@lucide/svelte';
	import { ask } from '#lib/confirm.svelte.ts';
	import { filterLabs, filterOf, type Lab } from '#lib/fleet.ts';
	import type { Size } from '#lib/plans.ts';
	import { ago, span } from '#lib/workshop.ts';

	let { data, form } = $props();
	// The server's clock at the last load: every "left" and "ago" moves with the refresh.
	const now = $derived(data.at);

	const filter = $derived(filterOf(page.url.searchParams));
	const labs = $derived(filterLabs(data.labs, filter));
	const sizes: Size[] = ['small', 'medium', 'large'];
	const workshops = $derived([
		...new Map(data.labs.flatMap((l) => (l.workshop ? [[l.workshop.id, l.workshop]] : []))).values()
	]);
	const filtered = $derived(Boolean(filter.size || filter.workshop));

	// Polling, not SSE: one query per admin tab every 10 s, paused while the tab is hidden.
	onMount(() => {
		const t = setInterval(() => document.hidden || invalidate('admin:fleet'), 10_000);
		return () => clearInterval(t);
	});

	function setFilter(key: 'size' | 'workshop', value: string) {
		const q = new URLSearchParams(page.url.search);
		if (value) q.set(key, value);
		else q.delete(key);
		goto(`?${q}`, { replace: true, reset: false });
	}

	const clock = (ms: number, seconds = false) =>
		new Date(ms).toLocaleTimeString('en-GB', {
			hour: '2-digit',
			minute: '2-digit',
			second: seconds ? '2-digit' : undefined
		});
	const labState: Record<string, [string, string]> = {
		requested: ['Waiting', 'bg-warning-50 text-warning-700'],
		provisioning: ['Starting', 'bg-warning-50 text-warning-700'],
		ready: ['Running', 'bg-success-50 text-success-600'],
		stopping: ['Stopping', 'bg-subtle text-fg-2']
	};
	let busy = $state('');
	/** Asks first, then posts; `key` marks the one button that waits. */
	const act =
		(key: string, title: string, ok: string): SubmitFunction =>
		async ({ cancel }) => {
			if (!(await ask({ title, ok, danger: true }))) return cancel();
			busy = key;
			return async ({ update }) => {
				await update({ reset: false });
				busy = '';
			};
		};
	const until = (ms: number) =>
		new Date(ms).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

	const left = (l: Lab) =>
		l.state !== 'ready' ? '' : l.expiresAt > now ? ago(l.expiresAt - now) : 'Ending';
	const states: Record<string, string> = {
		creating: 'bg-warning-50 text-warning-700',
		booting: 'bg-warning-50 text-warning-700',
		ready: 'bg-success-50 text-success-600',
		deleting: 'bg-subtle text-fg-2',
		quarantined: 'bg-danger-50 text-danger-700'
	};
</script>

<svelte:head><title>Fleet · Admin · KubeLab</title></svelte:head>

<h1 class="text-2xl font-semibold">Fleet</h1>
<p class="mt-1 text-sm text-muted tabular-nums">
	{data.vms.length} of {data.cap} lab machines. Machines still deleting count against the cap.
	{#if data.kill.paused}<span class="font-medium text-danger-700">New labs are paused.</span>{/if}
</p>

{#if data.kill.paused}
	<p
		class="mt-4 flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
		role="alert"
	>
		<OctagonX class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		The kill switch is on. Resume labs on the <a class="underline" href="/admin">Overview</a> page.
	</p>
{/if}

{#if form?.done}
	<p class="mt-4 flex gap-2 text-sm text-success-600" role="status">
		<CircleCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.done}
	</p>
{:else if form?.error}
	<p
		class="mt-4 flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
		role="alert"
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.error}
	</p>
{/if}

<section class="mt-6" aria-labelledby="labs-title">
	<div class="flex flex-wrap items-end gap-x-4 gap-y-2">
		<div class="mr-auto">
			<h2 id="labs-title" class="text-base font-semibold">Running labs</h2>
			<p class="mt-0.5 text-sm text-muted tabular-nums">
				{labs.length} of {data.labs.length} shown. Updated {clock(data.at, true)}, every 10 s.
			</p>
		</div>
		{#if data.labs.length}
			<div>
				<label class="label text-xs text-muted" for="f-size">Size</label>
				<select
					id="f-size"
					class="field h-8 w-auto pr-8"
					value={filter.size ?? ''}
					onchange={(e) => setFilter('size', e.currentTarget.value)}
				>
					<option value="">All sizes</option>
					{#each sizes as s (s)}<option value={s}>{s}</option>{/each}
				</select>
			</div>
			<div>
				<label class="label text-xs text-muted" for="f-workshop">Workshop</label>
				<select
					id="f-workshop"
					class="field h-8 w-auto max-w-56 pr-8"
					value={filter.workshop ?? ''}
					onchange={(e) => setFilter('workshop', e.currentTarget.value)}
				>
					<option value="">All labs</option>
					{#each workshops as w (w.id)}<option value={w.id}>{w.title}</option>{/each}
				</select>
			</div>
		{/if}
	</div>

	{#if labs.length}
		<div class="mt-3 overflow-x-auto card">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-xs text-muted">
					<tr>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Learner</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Machine</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Exercise</th>
						<th scope="col" class="px-4 py-2.5 text-right font-medium">Started</th>
						<th scope="col" class="px-4 py-2.5 text-right font-medium">Time left</th>
						<th scope="col" class="px-4 py-2.5 text-right font-medium">Last activity</th>
						<th scope="col" class="px-4 py-2.5 text-right font-medium">Checks</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">
							<span class="sr-only">Actions</span>
						</th>
					</tr>
				</thead>
				<tbody>
					{#each labs as l (l.env)}
						{@const [stateLabel, stateClass] = labState[l.state] ?? [
							l.state,
							'bg-subtle text-fg-2'
						]}
						<tr class="border-t border-line align-top">
							<th scope="row" class="max-w-56 px-4 py-2.5 text-left font-normal">
								<a class="font-medium break-words hover:underline" href="/admin/users/{l.user.id}">
									{l.user.name}
								</a>
								<span class="block truncate text-muted">{l.user.email}</span>
								{#if l.user.banned}<span
										class="mt-1 inline-block rounded-xs bg-danger-50 px-2 py-0.5 text-xs font-medium text-danger-700"
									>
										Suspended
									</span>{/if}
							</th>
							<td class="px-4 py-2.5">
								<span class="flex items-center gap-2">
									<span class="capitalize">{l.size}</span>
									<span class="rounded-xs px-2 py-0.5 text-xs font-medium {stateClass}">
										{stateLabel}
									</span>
								</span>
								{#if l.vm}
									<span class="mt-1 block font-mono text-xs text-fg-2">{l.vm.id.slice(0, 8)}</span>
									<span class="block font-mono text-xs break-all text-muted">
										{l.vm.ip ?? 'No IP'}
									</span>
								{:else}
									<span class="mt-1 block text-xs text-muted">No machine yet</span>
								{/if}
							</td>
							<td class="max-w-64 px-4 py-2.5">
								{#if l.exercise}
									<span class="block">{l.exercise.title}</span>
									<span class="block text-muted">{l.exercise.course}</span>
								{:else}
									<span class="text-muted">None opened</span>
								{/if}
								{#if l.workshop}
									<span class="mt-1 block truncate text-xs text-fg-2">
										Workshop {l.workshop.title} ({l.workshop.code})
									</span>
								{/if}
							</td>
							<td class="px-4 py-2.5 text-right text-fg-2 tabular-nums">
								{clock(l.readyAt ?? l.requestedAt)}
							</td>
							<td class="px-4 py-2.5 text-right text-fg-2 tabular-nums">{left(l) || '–'}</td>
							<td class="px-4 py-2.5 text-right text-fg-2 tabular-nums">
								{clock(l.lastActivityAt, true)}
							</td>
							<td class="px-4 py-2.5 text-right tabular-nums">{l.checks}</td>
							<td class="px-2 py-1.5">
								{#if l.vm?.quarantineUntil}
									<span
										class="inline-block rounded-xs bg-danger-50 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-danger-700"
									>
										Quarantine
									</span>
								{:else}
									<div class="flex flex-col items-start">
										{#if l.state !== 'stopping'}
											<form
												method="POST"
												action="?/stop"
												use:enhance={act(
													`stop:${l.env}`,
													`Stop the lab of ${l.user.email}? The terminal closes; the work is saved like at a normal stop.`,
													'Stop lab'
												)}
											>
												<input type="hidden" name="user" value={l.user.id} />
												<button
													class="btn-ghost btn-sm"
													disabled={busy === `stop:${l.env}`}
													aria-label="Stop the lab of {l.user.name}"
												>
													Stop
												</button>
											</form>
										{/if}
										{#if l.vm && (l.state === 'ready' || l.state === 'provisioning')}
											<form
												method="POST"
												action="?/quarantine"
												use:enhance={act(
													`q:${l.env}`,
													`Quarantine machine ${l.vm.id.slice(0, 8)} of ${l.user.email}? The lab stops, the machine loses internet access at once and is deleted after 24 h. Until then the account cannot start labs. The machine archives its own files as evidence, so treat them as unverified.`,
													'Quarantine'
												)}
											>
												<input type="hidden" name="env" value={l.env} />
												<button
													class="btn-ghost btn-sm text-danger-700 hover:text-danger-700"
													disabled={busy === `q:${l.env}`}
													aria-label="Quarantine the machine of {l.user.name}"
												>
													Quarantine
												</button>
											</form>
										{/if}
										{#if !l.user.banned}
											<form
												method="POST"
												action="?/suspend"
												use:enhance={act(
													`s:${l.env}`,
													`Suspend ${l.user.email}? The account is signed out, its lab stops and its subscription stops renewing. To keep the machine as evidence, quarantine it first.`,
													'Suspend'
												)}
											>
												<input type="hidden" name="user" value={l.user.id} />
												<button
													class="btn-ghost btn-sm text-danger-700 hover:text-danger-700"
													disabled={busy === `s:${l.env}`}
													aria-label="Suspend {l.user.name}"
												>
													Suspend
												</button>
											</form>
										{/if}
									</div>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<div class="mt-3 flex flex-col items-center card px-5 py-12 text-center">
			<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
				<MonitorOff class="size-5 text-faint" aria-hidden="true" />
			</span>
			{#if filtered}
				<p class="mt-3 text-sm font-semibold">No running lab matches these filters</p>
				<button
					class="mt-3 btn-secondary btn-sm"
					onclick={() => goto('?', { replace: true, reset: false })}
				>
					Show all labs
				</button>
			{:else}
				<p class="mt-3 text-sm font-semibold">No labs running</p>
				<p class="mt-1 text-sm text-muted">Labs show up here as soon as a learner starts one.</p>
			{/if}
		</div>
	{/if}
</section>

{#if data.quarantined.length}
	<section class="mt-8" aria-labelledby="quarantine-title">
		<h2 id="quarantine-title" class="text-base font-semibold">Quarantine</h2>
		<p class="mt-0.5 text-sm text-muted">
			No internet access, and the learner cannot start labs. Each machine archived its own files as
			evidence: unverified, since the learner was root. Each is deleted at the time shown; the
			provider bills it until then.
		</p>
		<ul class="mt-3 card-list text-sm">
			{#each data.quarantined as q (q.vm)}
				<li class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
					<span class="min-w-0">
						<span class="font-mono text-xs">{q.vm.slice(0, 8)}</span>
						<span class="ml-2 capitalize">{q.size}</span>
						<span class="block font-mono text-xs break-all text-muted">{q.ip ?? 'No IP'}</span>
					</span>
					<span class="min-w-0">
						{#if q.user}
							<a class="font-medium hover:underline" href="/admin/users/{q.user.id}">
								{q.user.name ?? 'Deleted account'}
							</a>
							<span class="block truncate text-muted">{q.user.email ?? q.user.id}</span>
						{:else}
							<span class="text-muted">No learner</span>
						{/if}
					</span>
					<span class="text-fg-2 tabular-nums">
						{q.state === 'quarantined' ? `Deleted ${until(q.until)}` : 'Archiving as evidence'}
					</span>
					{#if q.state === 'quarantined'}
						<form
							method="POST"
							action="?/endQuarantine"
							use:enhance={act(
								`end:${q.vm}`,
								`Delete machine ${q.vm.slice(0, 8)} now? Its archive stays as evidence for 90 days.`,
								'Delete now'
							)}
						>
							<input type="hidden" name="vm" value={q.vm} />
							<button class="btn-secondary btn-sm" disabled={busy === `end:${q.vm}`}>
								Delete now
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}

<section class="mt-8" aria-labelledby="vms-title">
	<h2 id="vms-title" class="text-base font-semibold">Machines</h2>
	{#if data.vms.length}
		<div class="mt-3 overflow-x-auto card">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-xs text-muted">
					<tr>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">ID</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Size</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">State</th>
						<th scope="col" class="px-4 py-2.5 text-left font-medium">Use</th>
						<th scope="col" class="px-4 py-2.5 text-right font-medium">Age</th>
						<th scope="col" class="px-4 py-2.5 text-right font-medium">Paid for</th>
						<th scope="col" class="px-4 py-2.5 text-right font-medium">Last seen</th>
					</tr>
				</thead>
				<tbody>
					{#each data.vms as v (v.id)}
						<tr class="border-t border-line">
							<th scope="row" class="px-4 py-2.5 text-left font-mono text-xs font-normal">
								{v.id.slice(0, 8)}
								<span class="block font-sans text-muted">{v.provider}</span>
							</th>
							<td class="px-4 capitalize">{v.size}</td>
							<td class="px-4">
								<span
									class="rounded-xs px-2 py-0.5 text-xs font-medium {states[v.state] ??
										'bg-subtle text-fg-2'}"
								>
									{v.state}
								</span>
								{#if v.error}<span class="mt-1 block text-xs text-danger-700">{v.error}</span>{/if}
							</td>
							<td class="px-4 text-fg-2">{v.claimed ? 'Claimed' : 'Warm'}</td>
							<td class="px-4 text-right text-fg-2 tabular-nums">{ago(now - v.createdAt)}</td>
							<td class="px-4 text-right text-fg-2 tabular-nums">
								{v.paidUntil > now ? `${ago(v.paidUntil - now)} left` : 'Ended'}
							</td>
							<td class="px-4 text-right text-fg-2 tabular-nums">
								{v.lastSeenAt ? `${ago(now - v.lastSeenAt)} ago` : 'Never'}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<div class="mt-3 flex flex-col items-center card px-5 py-12 text-center">
			<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
				<Server class="size-5 text-faint" aria-hidden="true" />
			</span>
			<p class="mt-3 text-sm font-semibold">No machines</p>
			<p class="mt-1 text-sm text-muted">The orchestrator creates them when learners start labs.</p>
		</div>
	{/if}
</section>

<!-- grid-cols-1: an implicit column grows to its longest line, a truncated title too. -->
<div class="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
	<section class="card p-5" aria-labelledby="res-title">
		<h2 id="res-title" class="text-base font-semibold">Workshop reservations</h2>
		{#if data.reservations.length}
			<ul class="mt-3 divide-y divide-line text-sm">
				{#each data.reservations as r (r.id)}
					<li class="flex justify-between gap-4 py-2">
						<span class="min-w-0">
							<span class="block truncate">{r.workshop ?? 'No workshop'}</span>
							<span class="text-fg-2">{span(r.startsAt, r.endsAt)}</span>
						</span>
						<span class="shrink-0 tabular-nums">{r.count} × {r.size}</span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="mt-3 text-sm text-muted">No upcoming reservations.</p>
		{/if}
	</section>

	<section class="card p-5" aria-labelledby="fail-title">
		<h2 id="fail-title" class="text-base font-semibold">Failed lab starts, last 24 hours</h2>
		{#if data.failures.length}
			<ul class="mt-3 divide-y divide-line text-sm">
				{#each data.failures as f (f.error)}
					<li class="flex justify-between gap-4 py-2">
						<span class="min-w-0 font-mono text-xs break-words text-danger-700">{f.error}</span>
						<span class="shrink-0 text-muted tabular-nums">
							{f.n} ×, last {ago(now - f.last)} ago
						</span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="mt-3 text-sm text-muted">No failed starts.</p>
		{/if}
	</section>
</div>
