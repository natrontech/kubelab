<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { CircleCheck, CircleMinus, OctagonX, RefreshCw, TriangleAlert } from '@lucide/svelte';
	import type { Level } from '#lib/server/system.ts';
	import PoolChart from './PoolChart.svelte';

	let { data } = $props();

	const RUNBOOK = 'https://github.com/natrontech/kubelab/blob/main/docs/runbooks/platform.md#';
	const look: Record<Level, { icon: typeof CircleCheck; cls: string; sr: string }> = {
		ok: { icon: CircleCheck, cls: 'text-success-600', sr: 'OK' },
		warn: { icon: TriangleAlert, cls: 'text-warning-700', sr: 'Needs a look' },
		bad: { icon: OctagonX, cls: 'text-danger-700', sr: 'Problem' },
		off: { icon: CircleMinus, cls: 'text-faint', sr: 'Not checked' }
	};
	const order: Record<Level, number> = { bad: 0, warn: 1, off: 2, ok: 3 };
	const sorted = $derived([...data.checks].sort((a, b) => order[a.level] - order[b.level]));
	const bad = $derived(data.checks.filter((c) => c.level === 'bad'));
	const warn = $derived(data.checks.filter((c) => c.level === 'warn'));
	const at = $derived(
		new Date(data.at).toLocaleTimeString('en-GB', { timeZone: 'UTC', timeStyle: 'medium' })
	);
	const hhmm = (t: number) =>
		new Date(t).toLocaleTimeString('en-GB', {
			timeZone: 'UTC',
			hour: '2-digit',
			minute: '2-digit'
		});
	let busy = $state(false);
	async function refresh() {
		busy = true;
		await invalidateAll();
		busy = false;
	}
</script>

<svelte:head><title>System · Admin · KubeLab</title></svelte:head>

<div class="flex flex-wrap items-start justify-between gap-3">
	<div>
		<h1 class="text-2xl font-semibold">System</h1>
		<p class="mt-1 text-sm text-muted tabular-nums">Checked at {at} UTC.</p>
	</div>
	<button type="button" class="btn-secondary" onclick={refresh} disabled={busy}>
		<RefreshCw class="size-4 {busy ? 'animate-spin' : ''}" aria-hidden="true" />
		Check again
	</button>
</div>

<p
	class="mt-6 flex gap-2 rounded-md border p-3 text-sm {bad.length
		? 'border-danger-200 bg-danger-50 text-danger-700'
		: warn.length
			? 'border-warning-200 bg-warning-50 text-warning-700'
			: 'border-success-200 bg-success-50 text-success-600'}"
	role="status"
>
	{#if bad.length}
		<OctagonX class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span>
			Not OK: {bad.length}
			{bad.length === 1 ? 'check' : 'checks'}{warn.length ? `, and ${warn.length} to look at` : ''}.
			The worst come first below.
		</span>
	{:else if warn.length}
		<TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span>Running, with {warn.length} to look at. They come first below.</span>
	{:else}
		<CircleCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span>Everything is OK.</span>
	{/if}
</p>

<ul class="mt-6 divide-y divide-line card" aria-label="Checks">
	{#each sorted as c (c.name)}
		{@const l = look[c.level]}
		<li class="flex gap-3 px-5 py-4">
			<l.icon class="mt-0.5 size-5 shrink-0 {l.cls}" aria-hidden="true" />
			<div class="min-w-0 flex-1">
				<div class="flex flex-wrap justify-between gap-x-4 gap-y-1">
					<h2 class="text-sm font-semibold">
						{c.name}<span class="sr-only">{` (${l.sr})`}</span>
					</h2>
					<span class="text-sm text-fg-2 tabular-nums">{c.value}</span>
				</div>
				{#if c.detail}
					<p class="mt-1 text-sm text-muted">{c.detail}</p>
				{/if}
				<!-- An OK row that explains itself keeps its links. -->
				{#if c.level !== 'ok' || c.detail}
					<p class="mt-2 flex flex-wrap gap-x-4 text-sm">
						<a
							class="font-medium text-accent-600 hover:underline"
							href="{RUNBOOK}{c.runbook}"
							rel="noopener"
							target="_blank"
						>
							Runbook: {c.name}
						</a>
						{#if c.more}<a class="font-medium text-accent-600 hover:underline" href={c.more.href}>
								{c.more.label}
							</a>{/if}
					</p>
				{/if}
			</div>
		</li>
	{/each}
</ul>

<section class="mt-10" aria-labelledby="scaling">
	<h2 id="scaling" class="text-lg font-semibold">Warm pool scaling</h2>
	<details class="mt-2 max-w-prose text-sm">
		<summary class="cursor-pointer font-medium text-accent-600">How the pool scales</summary>
		<p class="mt-2 text-fg-2">
			Each size keeps idle VMs ready so a lab starts without a cold boot. Their number is the
			target. The target covers the lab starts expected while one VM boots, plus two standard
			deviations, and never drops below the size's minimum. Expected starts come from the same hour
			of the week over the last 4 weeks. VMs reserved for a running workshop add to it. Below
			target, the orchestrator creates VMs. The provider bills every started hour, so a VM only goes
			shortly before its paid hour ends: an idle VM above target is deleted then, and one the pool
			needs is kept for another hour. A VM a learner leaves is rebuilt for the pool while its paid
			hour runs or the pool is short, and deleted otherwise.
		</p>
	</details>
	<p class="mt-2 text-sm text-muted">
		Times in UTC. Every VM with its state is on <a
			class="font-medium text-accent-600 hover:underline"
			href="/admin/fleet"
		>
			Fleet
		</a>.
	</p>
	{#each data.scaling as s (s.size)}
		<div class="mt-4 card p-5">
			<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h3 class="text-sm font-semibold capitalize">{s.size}</h3>
				<p class="text-sm text-fg-2 tabular-nums">
					Now: {s.idle} idle, {s.busy} in use, target {s.target ?? 'unknown'}
				</p>
			</div>
			<PoolChart size={s.size} points={s.timeline} now={data.at} />
			<h4 class="mt-5 text-sm font-semibold">Decisions in the last 24 hours</h4>
			{#if s.decisions.length}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<ol
					class="mt-2 max-h-56 space-y-1.5 overflow-y-auto text-sm"
					tabindex="0"
					aria-label="Decisions for {s.size}"
				>
					{#each s.decisions as d (d.id)}
						<li class="flex gap-3">
							<time
								class="shrink-0 text-muted tabular-nums"
								datetime={new Date(d.at).toISOString()}
							>
								{hhmm(d.at)}
							</time>
							<span class="text-fg-2">{d.text}</span>
						</li>
					{/each}
				</ol>
			{:else}
				<p class="mt-2 text-sm text-muted">None: the pool stayed at its target.</p>
			{/if}
		</div>
	{:else}
		<p class="mt-4 card px-5 py-4 text-sm text-muted">
			No pool activity in the last 24 hours. The orchestrator logs a sample of every size each 5
			minutes while it runs.
		</p>
	{/each}
</section>
