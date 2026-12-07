<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { CircleCheck, CircleMinus, OctagonX, RefreshCw, TriangleAlert } from '@lucide/svelte';
	import type { Level } from '#lib/server/system.ts';

	let { data } = $props();

	// ponytail: v2 until main is fast-forwarded to it.
	const RUNBOOK = 'https://github.com/natrontech/kubelab/blob/v2/docs/runbooks/platform.md#';
	const look: Record<Level, { icon: typeof CircleCheck; cls: string; sr: string }> = {
		ok: { icon: CircleCheck, cls: 'text-success-600', sr: 'OK' },
		warn: { icon: TriangleAlert, cls: 'text-warning-700', sr: 'Needs a look' },
		bad: { icon: OctagonX, cls: 'text-danger-700', sr: 'Problem' },
		off: { icon: CircleMinus, cls: 'text-faint', sr: 'Not checked' }
	};
	const bad = $derived(data.checks.filter((c) => c.level === 'bad'));
	const warn = $derived(data.checks.filter((c) => c.level === 'warn'));
	const at = $derived(
		new Date(data.at).toLocaleTimeString('en-GB', { timeZone: 'UTC', timeStyle: 'medium' })
	);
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
		<span>Not OK: {bad.map((c) => c.name).join(', ')}.</span>
	{:else if warn.length}
		<TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span>Running, with {warn.length} to look at: {warn.map((c) => c.name).join(', ')}.</span>
	{:else}
		<CircleCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span>Everything is OK.</span>
	{/if}
</p>

<ul class="mt-6 divide-y divide-line card" aria-label="Checks">
	{#each data.checks as c (c.name)}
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
				{#if c.level !== 'ok'}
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
