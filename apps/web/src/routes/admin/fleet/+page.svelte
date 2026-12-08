<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { CircleAlert, CircleCheck, MonitorOff, OctagonX, Server } from '@lucide/svelte';
	import { ask } from '#lib/confirm.svelte.ts';
	import {
		filterLabs,
		filterOf,
		RULES,
		type Lab,
		type Severity,
		type Traffic
	} from '#lib/fleet.ts';
	import type { Size } from '#lib/plans.ts';
	import { ago, span } from '#lib/workshop.ts';
	import RowMenu from '#lib/components/admin/RowMenu.svelte';

	let { data, form } = $props();
	// The server's clock at the last load: every "left" and "ago" moves with the refresh.
	const now = $derived(data.at);

	const filter = $derived(filterOf(page.url.searchParams));
	const labs = $derived(filterLabs(data.labs, filter));
	const sizes: Size[] = ['small', 'medium', 'large'];
	const workshops = $derived([
		...new Map(data.labs.flatMap((l) => (l.workshop ? [[l.workshop.id, l.workshop]] : []))).values()
	]);
	const filtered = $derived(Boolean(filter.size || filter.workshop || filter.flagged));

	// Polling, not SSE: one query per admin tab every 10 s, paused while the tab is hidden.
	onMount(() => {
		const t = setInterval(() => document.hidden || invalidate('admin:fleet'), 10_000);
		return () => clearInterval(t);
	});

	function setFilter(key: 'size' | 'workshop' | 'flagged', value: string) {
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
	const severity: Record<Severity, [string, string]> = {
		high: ['High', 'bg-danger-50 text-danger-700'],
		medium: ['Medium', 'bg-warning-50 text-warning-700'],
		low: ['Low', 'bg-subtle text-fg-2']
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
	const bytes = (n: number) =>
		n < 1e3
			? `${n} B`
			: n < 1e6
				? `${Math.round(n / 1e3)} kB`
				: n < 1e9
					? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`
					: `${(n / 1e9).toFixed(n < 1e10 ? 1 : 0)} GB`;
	const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
	const blocked = (t: Traffic) =>
		[
			t.dnsRefused && plural(t.dnsRefused, 'lookup'),
			t.proxyDenied && plural(t.proxyDenied, 'connect')
		]
			.filter(Boolean)
			.join(' and ');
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

{#each Object.entries(data.minimums) as [size, warm] (size)}
	<form
		method="POST"
		action="?/resetMinimum"
		class="mt-4 flex flex-wrap items-center gap-3 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-700"
	>
		<span class="flex-1">
			Claude keeps {warm} idle {size}
			{warm === 1 ? 'machine' : 'machines'} warm. Each one is billed every hour it exists.
		</span>
		<input type="hidden" name="size" value={size} />
		<button class="btn-secondary btn-sm">Back to the default</button>
	</form>
{/each}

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

{#if data.flags.length}
	<section class="mt-6" aria-labelledby="flags-title">
		<h2 id="flags-title" class="text-base font-semibold">Flags</h2>
		<p class="mt-0.5 text-sm text-muted">
			Threshold rules over each lab's traffic. They only flag: you decide whether to stop,
			quarantine or suspend. Kept 90 days, a dismissed flag 30 days.
		</p>
		<ul class="mt-3 card-list text-sm">
			{#each data.flags as f (f.id)}
				{@const [sevLabel, sevClass] = severity[f.severity]}
				<li id="flag-{f.id}" class="flex flex-wrap items-start gap-x-6 gap-y-2 px-5 py-3">
					<span class="w-40 shrink-0">
						<span class="rounded-xs px-2 py-0.5 text-xs font-medium {sevClass}">{sevLabel}</span>
						<span class="mt-1 block font-medium">{RULES[f.rule] ?? f.rule}</span>
					</span>
					<span class="w-52 min-w-0 shrink-0">
						<a class="font-medium break-words hover:underline" href="/admin/users/{f.user.id}">
							{f.user.name ?? 'Deleted account'}
						</a>
						<span class="block truncate text-muted">{f.user.email ?? f.user.id}</span>
						<span class="block font-mono text-xs text-muted">{f.vm.slice(0, 8)}</span>
					</span>
					<span class="min-w-0 flex-1 basis-64">
						<span class="block break-words text-fg-2">{f.evidence}</span>
						{#if f.names.length}
							<span class="mt-1 flex flex-wrap items-baseline gap-1 text-xs">
								<span class="text-muted">Refused names</span>
								{#each f.names as n, i (i)}
									<code class="rounded-xs bg-subtle px-1.5 py-0.5 break-all text-fg-2">{n}</code>
								{/each}
							</span>
						{/if}
						<span class="mt-1 block text-xs text-muted tabular-nums">
							First {until(f.firstSeen)}, last {until(f.lastSeen)}
						</span>
					</span>
					<form
						method="POST"
						action="?/dismissFlag"
						use:enhance={act(
							`flag:${f.id}`,
							`Dismiss the flag ${RULES[f.rule] ?? f.rule} of ${f.user.email ?? f.user.id}? It stays dismissed for this lab, and the rules keep watching its other signals.`,
							'Dismiss'
						)}
					>
						<input type="hidden" name="flag" value={f.id} />
						<button
							class="btn-secondary btn-sm"
							disabled={busy === `flag:${f.id}`}
							aria-label="Dismiss the flag {RULES[f.rule] ?? f.rule} of {f.user.name ?? f.user.id}"
						>
							Dismiss
						</button>
					</form>
				</li>
			{/each}
		</ul>
	</section>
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
			<label class="flex h-8 items-center gap-2 text-sm">
				<input
					type="checkbox"
					class="size-4 accent-accent-600"
					checked={filter.flagged ?? false}
					onchange={(e) => setFilter('flagged', e.currentTarget.checked ? '1' : '')}
				/>
				Flagged only
			</label>
		{/if}
	</div>

	{#if labs.length}
		<div class="mt-3 overflow-x-auto card">
			<table class="w-full text-sm">
				<thead class="bg-subtle text-xs text-muted">
					<tr>
						<th scope="col" class="w-full px-4 py-2.5 text-left font-medium md:w-auto">Learner</th>
						<th scope="col" class="hidden px-4 py-2.5 text-left font-medium md:table-cell">
							Machine
						</th>
						<th scope="col" class="hidden px-4 py-2.5 text-left font-medium lg:table-cell">
							Exercise
						</th>
						<th scope="col" class="hidden px-4 py-2.5 text-right font-medium xl:table-cell">
							Started
						</th>
						<th scope="col" class="hidden px-4 py-2.5 text-right font-medium md:table-cell">
							Time left
						</th>
						<th scope="col" class="hidden px-4 py-2.5 text-right font-medium xl:table-cell">
							Last activity
						</th>
						<th scope="col" class="hidden px-4 py-2.5 text-right font-medium lg:table-cell">
							Checks
						</th>
						<th scope="col" class="hidden px-4 py-2.5 text-right font-medium lg:table-cell">
							Traffic, 15 min
						</th>
						<th scope="col" class="w-12 px-4 py-2.5 text-left font-medium">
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
							<th scope="row" class="max-w-0 px-4 py-2.5 text-left font-normal md:max-w-48">
								<a
									class="block truncate font-medium hover:underline md:break-words md:whitespace-normal"
									href="/admin/users/{l.user.id}"
									title={l.user.name}
								>
									{l.user.name}
								</a>
								<span class="block truncate text-muted" title={l.user.email}>{l.user.email}</span>
								<span class="mt-1 flex items-center gap-2 md:hidden">
									<span class="rounded-xs px-2 py-0.5 text-xs font-medium {stateClass}">
										{stateLabel}
									</span>
									<span class="truncate text-xs text-fg-2">
										<span class="capitalize">{l.size}</span>{#if left(l)}{' '}· {left(l)} left{/if}
									</span>
								</span>
								{#if l.user.banned}<span
										class="mt-1 inline-block rounded-xs bg-danger-50 px-2 py-0.5 text-xs font-medium text-danger-700"
									>
										Suspended
									</span>{/if}
								{#each l.flags as f (f.id)}
									<a
										class="mt-1 mr-1 inline-block rounded-xs px-2 py-0.5 text-xs font-medium hover:underline {severity[
											f.severity
										][1]}"
										href="#flag-{f.id}"
									>
										<span class="sr-only">{severity[f.severity][0]} flag:</span>
										{RULES[f.rule] ?? f.rule}
									</a>
								{/each}
							</th>
							<td class="hidden px-4 py-2.5 md:table-cell">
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
							<td class="hidden max-w-52 px-4 py-2.5 lg:table-cell">
								{#if l.exercise}
									<span class="block">{l.exercise.title}</span>
									<span class="block text-muted">{l.exercise.course}</span>
								{:else}
									<span class="text-muted">None opened</span>
								{/if}
								{#if l.workshop}
									<span
										class="mt-1 block truncate text-xs text-fg-2"
										title="{l.workshop.title} ({l.workshop.code})"
									>
										Workshop {l.workshop.title} ({l.workshop.code})
									</span>
								{/if}
							</td>
							<td class="hidden px-4 py-2.5 text-right text-fg-2 tabular-nums xl:table-cell">
								{clock(l.readyAt ?? l.requestedAt)}
							</td>
							<td class="hidden px-4 py-2.5 text-right text-fg-2 tabular-nums md:table-cell">
								{left(l) || '–'}
							</td>
							<td class="hidden px-4 py-2.5 text-right text-fg-2 tabular-nums xl:table-cell">
								{clock(l.lastActivityAt, true)}
							</td>
							<td class="hidden px-4 py-2.5 text-right tabular-nums lg:table-cell">{l.checks}</td>
							<td class="hidden min-w-36 px-4 py-2.5 text-right tabular-nums lg:table-cell">
								{#if l.traffic}
									{@const b = blocked(l.traffic)}
									<span class="block whitespace-nowrap text-fg-2">{bytes(l.traffic.out)} out</span>
									<span class="block whitespace-nowrap text-fg-2">{bytes(l.traffic.in)} in</span>
									<span class="block text-xs {b ? 'text-warning-700' : 'text-muted'}">
										{b ? `${b} blocked` : 'Nothing blocked'}
									</span>
								{:else}
									<span class="whitespace-nowrap text-muted">Not counted</span>
								{/if}
							</td>
							<td class="px-2 py-1.5 text-right">
								{#if l.vm?.quarantineUntil}
									<span
										class="inline-block rounded-xs bg-danger-50 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-danger-700"
									>
										Quarantine
									</span>
								{:else}
									<RowMenu
										target={l.user.email}
										items={[
											...(l.state !== 'stopping'
												? [
														{
															label: 'Stop lab',
															action: '?/stop',
															fields: { user: l.user.id },
															confirm: `Stop the lab of ${l.user.email}? The terminal closes; the work is saved like at a normal stop.`,
															ok: 'Stop lab'
														}
													]
												: []),
											...(l.vm && (l.state === 'ready' || l.state === 'provisioning')
												? [
														{
															label: 'Quarantine machine',
															action: '?/quarantine',
															fields: { env: l.env },
															confirm: `Quarantine machine ${l.vm.id.slice(0, 8)} of ${l.user.email}? The lab stops, the machine loses internet access at once and is deleted after 24 h. Until then the account cannot start labs. The machine archives its own files as evidence, so treat them as unverified.`,
															ok: 'Quarantine',
															danger: true
														}
													]
												: []),
											...(!l.user.banned
												? [
														{
															label: 'Suspend learner',
															action: '?/suspend',
															fields: { user: l.user.id },
															confirm: `Suspend ${l.user.email}? The account is signed out, its lab stops and its subscription stops renewing. To keep the machine as evidence, quarantine it first.`,
															ok: 'Suspend',
															danger: true
														}
													]
												: [])
										]}
									/>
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
						<th scope="col" class="hidden px-4 py-2.5 text-left font-medium lg:table-cell">Use</th>
						<th scope="col" class="hidden px-4 py-2.5 text-right font-medium xl:table-cell">Age</th>
						<th scope="col" class="hidden px-4 py-2.5 text-right font-medium lg:table-cell">
							Paid for
						</th>
						<th scope="col" class="hidden px-4 py-2.5 text-right font-medium xl:table-cell">
							Last seen
						</th>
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
								<span class="mt-1 block text-xs whitespace-nowrap text-muted lg:hidden">
									{v.claimed ? 'Claimed' : 'Warm'} · {v.paidUntil > now
										? `${ago(v.paidUntil - now)} paid`
										: 'Ended'}
								</span>
								{#if v.error}<span class="mt-1 block text-xs break-words text-danger-700">
										{v.error}
									</span>{/if}
							</td>
							<td class="hidden px-4 text-fg-2 lg:table-cell">{v.claimed ? 'Claimed' : 'Warm'}</td>
							<td
								class="hidden px-4 text-right whitespace-nowrap text-fg-2 tabular-nums xl:table-cell"
							>
								{ago(now - v.createdAt)}
							</td>
							<td
								class="hidden px-4 text-right whitespace-nowrap text-fg-2 tabular-nums lg:table-cell"
							>
								{v.paidUntil > now ? `${ago(v.paidUntil - now)} left` : 'Ended'}
							</td>
							<td
								class="hidden px-4 text-right whitespace-nowrap text-fg-2 tabular-nums xl:table-cell"
							>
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
