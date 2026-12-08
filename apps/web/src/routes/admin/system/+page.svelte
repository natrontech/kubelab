<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { CircleCheck, CircleMinus, OctagonX, RefreshCw, TriangleAlert } from '@lucide/svelte';
	import type { Level } from '#lib/server/system.ts';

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

<!-- What the pool did, closed: the checks above are the page. -->
{#if data.decisions.length}
	<details class="mt-6 px-5 text-sm">
		<summary class="cursor-pointer text-muted hover:text-fg">
			Pool decisions, last 24 hours ({data.decisions.length})
		</summary>
		<p class="mt-3 text-muted">
			The orchestrator keeps idle VMs ready for the lab starts it expects. Times in UTC.
		</p>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<ol class="mt-2 max-h-96 space-y-1.5 overflow-y-auto" tabindex="0" aria-label="Pool decisions">
			{#each data.decisions as d (d.id)}
				<li class="flex gap-3">
					<time class="shrink-0 text-muted tabular-nums" datetime={new Date(d.at).toISOString()}>
						{hhmm(d.at)}
					</time>
					<span class="text-fg-2">{d.text}</span>
				</li>
			{/each}
		</ol>
	</details>
{:else}
	<p class="mt-6 px-5 text-sm text-muted">No pool decisions in the last 24 hours.</p>
{/if}
