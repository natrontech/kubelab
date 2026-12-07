<script lang="ts">
	import { OctagonX, Server } from '@lucide/svelte';
	import { ago, span } from '#lib/workshop.ts';

	let { data } = $props();
	const now = Date.now();
	const states: Record<string, string> = {
		creating: 'bg-warning-50 text-warning-700',
		booting: 'bg-warning-50 text-warning-700',
		ready: 'bg-success-50 text-success-600',
		deleting: 'bg-subtle text-fg-2'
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

<section class="mt-6" aria-labelledby="vms-title">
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
