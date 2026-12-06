<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { ArrowDown, ArrowUp, CircleAlert, Loader, OctagonX } from '@lucide/svelte';
	import { money } from '#lib/money.ts';

	let { data, form } = $props();

	const ranges = [
		['today', 'Today (UTC)'],
		['7d', '7 days'],
		['30d', '30 days']
	] as const;
	const k = $derived(data.kpis);
	const p = $derived(data.prev);
	const round = (n: number) => Math.round(n * 10) / 10;

	type Card = { label: string; value: string; delta?: number; worseWhenUp?: boolean };
	const cards: Card[] = $derived([
		{ label: 'Sign-ups', value: String(k.signups), delta: k.signups - p.signups },
		{ label: 'Active learners', value: String(k.active), delta: k.active - p.active },
		{ label: 'Labs running now', value: String(data.snap.running) },
		{ label: 'Lab hours', value: String(round(k.hours)), delta: round(k.hours - p.hours) },
		{ label: 'Paying customers', value: String(data.snap.paying) },
		{
			label: 'Failed lab starts',
			value: String(k.failed),
			delta: k.failed - p.failed,
			worseWhenUp: true
		}
	]);
	const peak = $derived(Math.max(1, ...data.days.flatMap((d) => [d.signups, d.firstPass])));
	const empty = $derived(data.days.every((d) => !d.signups && !d.firstPass));
	const dayFmt = new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});

	const c = $derived(data.costs);
	const costDays = $derived([...c.days].reverse());
	const costPeak = $derived(Math.max(1, ...c.days.map((d) => d.total)));
	const cost = (n: number) => money(n, c.price?.currency);

	let busy = $state(false);
	let confirmText = $state('');
	let killDlg = $state<HTMLDialogElement>();
	const act: SubmitFunction = () => {
		busy = true;
		return async ({ result, update }) => {
			await update();
			busy = false;
			if (result.type === 'success') {
				killDlg?.close();
				confirmText = '';
				// The button pressed is gone: focus its counterpart.
				await tick();
				document.getElementById(data.kill.paused ? 'resume-labs' : 'stop-labs')?.focus();
			}
		};
	};
</script>

<svelte:head><title>Overview · Admin · KubeLab</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-4">
	<h1 class="text-2xl font-semibold">Overview</h1>
	<nav aria-label="Time range" class="inline-flex rounded-md bg-subtle p-1">
		{#each ranges as [id, label] (id)}
			<a
				href="?range={id}"
				class="rounded-sm px-3 py-1 text-sm font-medium {data.range === id
					? 'bg-surface text-fg shadow-xs'
					: 'text-muted hover:text-fg'}"
				aria-current={data.range === id ? 'page' : undefined}
			>
				{label}
			</a>
		{/each}
	</nav>
</div>

{#if data.kill.paused}
	<p
		class="mt-6 flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
		role="alert"
	>
		<OctagonX class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
		New labs are paused. Resume them in the danger zone below.
	</p>
{/if}

<dl class="mt-6 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
	{#each cards as c (c.label)}
		<div class="card p-5">
			<dt class="text-sm text-muted">{c.label}</dt>
			<dd class="mt-1 text-3xl font-semibold tabular-nums">{c.value}</dd>
			{#if c.delta !== undefined}
				{@const bad = c.worseWhenUp ? c.delta > 0 : c.delta < 0}
				<dd
					class="mt-1 flex items-center gap-1 text-sm tabular-nums {c.delta === 0
						? 'text-muted'
						: bad
							? 'text-danger-700'
							: 'text-success-600'}"
				>
					{#if c.delta > 0}<ArrowUp
							class="size-3.5"
							aria-hidden="true"
						/>{:else if c.delta < 0}<ArrowDown class="size-3.5" aria-hidden="true" />{/if}
					{c.delta === 0
						? 'Same as the period before'
						: `${c.delta > 0 ? '+' : '−'}${Math.abs(c.delta)} vs. the period before`}
				</dd>
			{/if}
		</div>
	{/each}
</dl>

<div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
	<section class="card p-5" aria-labelledby="daily-title">
		<h2 id="daily-title" class="text-base font-semibold">Sign-ups and first passing check</h2>
		<p class="mt-1 flex gap-4 text-sm text-muted">
			<span class="inline-flex items-center gap-1.5">
				<span class="size-2.5 rounded-xs bg-accent-500" aria-hidden="true"></span>Sign-ups
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="size-2.5 rounded-xs bg-faint" aria-hidden="true"></span>First passing check
			</span>
		</p>
		{#if empty}
			<p class="mt-6 text-sm text-muted">No data for this range.</p>
		{:else}
			<!-- Focusable so keyboard users can scroll a long table (WCAG 2.1.1). -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="mt-4 max-h-96 overflow-y-auto"
				tabindex="0"
				role="region"
				aria-label="Sign-ups by day"
			>
				<table class="w-full text-sm">
					<thead class="sticky top-0 bg-surface text-xs text-muted">
						<tr>
							<th scope="col" class="py-1.5 pr-3 text-left font-medium">Day (UTC)</th>
							<th scope="col" class="py-1.5 text-left font-medium">Sign-ups</th>
							<th scope="col" class="py-1.5 pl-3 text-left font-medium">First passing check</th>
						</tr>
					</thead>
					<tbody>
						{#each data.days as d (d.day)}
							<tr class="border-t border-line">
								<th
									scope="row"
									class="py-1.5 pr-3 text-left font-normal whitespace-nowrap text-fg-2"
								>
									{dayFmt.format(new Date(d.day))}
								</th>
								<td class="w-[40%] py-1.5">
									<span class="flex items-center gap-2">
										<span
											class="h-3 rounded-xs bg-accent-500"
											style="width: {(d.signups / peak) * 80}%"
											aria-hidden="true"
										></span>
										<span class="tabular-nums">{d.signups}</span>
									</span>
								</td>
								<td class="w-[40%] py-1.5 pl-3">
									<span class="flex items-center gap-2">
										<span
											class="h-3 rounded-xs bg-faint"
											style="width: {(d.firstPass / peak) * 80}%"
											aria-hidden="true"
										></span>
										<span class="tabular-nums">{d.firstPass}</span>
									</span>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>

	<section class="card p-5" aria-labelledby="fleet-title">
		<div class="flex items-baseline justify-between">
			<h2 id="fleet-title" class="text-base font-semibold">Fleet</h2>
			<a href="/admin/fleet" class="text-sm font-medium text-accent-600 hover:underline">All VMs</a>
		</div>
		{#if data.fleet.length}
			<div class="mt-4 overflow-x-auto">
				<table class="w-full text-sm">
					<thead class="bg-subtle text-xs text-muted">
						<tr>
							<th scope="col" class="px-3 py-2 text-left font-medium">Size</th>
							<th scope="col" class="px-3 py-2 text-right font-medium">Warm</th>
							<th scope="col" class="px-3 py-2 text-right font-medium">Claimed</th>
							<th scope="col" class="px-3 py-2 text-right font-medium">Starting</th>
							<th scope="col" class="px-3 py-2 text-right font-medium">Deleting</th>
							<th scope="col" class="px-3 py-2 text-right font-medium">Failed, 1 h</th>
						</tr>
					</thead>
					<tbody>
						{#each data.fleet as f (f.size)}
							<tr class="border-b border-line">
								<th scope="row" class="px-3 py-2.5 text-left font-medium capitalize">{f.size}</th>
								<td class="px-3 text-right tabular-nums">{f.warm}</td>
								<td class="px-3 text-right tabular-nums">{f.claimed}</td>
								<td class="px-3 text-right tabular-nums">{f.starting}</td>
								<td class="px-3 text-right tabular-nums">{f.deleting}</td>
								<td class="px-3 text-right tabular-nums">
									{#if f.failed > 0}
										<span
											class="rounded-xs bg-danger-50 px-2 py-0.5 text-xs font-medium text-danger-700"
										>
											{f.failed} failed
										</span>
									{:else}0{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p class="mt-6 text-sm text-muted">No VMs right now.</p>
		{/if}
	</section>
</div>

<section class="mt-6 card p-5" aria-labelledby="cost-title">
	<h2 id="cost-title" class="text-base font-semibold">Lab machine hours, last 30 days</h2>
	<p class="mt-1 text-sm text-muted">
		Billed hours: every started hour counts while a machine exists, warm or claimed.
	</p>
	{#if c.total === 0}
		<p class="mt-6 text-sm text-muted">No billed machine hours in the last 30 days.</p>
	{:else}
		<dl class="mt-4 flex flex-wrap gap-x-8 gap-y-3">
			<div>
				<dt class="text-sm text-muted">All sizes</dt>
				<dd class="text-2xl font-semibold tabular-nums">{c.total} h</dd>
			</div>
			{#each c.sizes as s (s)}
				<div>
					<dt class="text-sm text-muted capitalize">{s}</dt>
					<dd class="text-2xl font-semibold tabular-nums">{c.totals[s] ?? 0} h</dd>
				</div>
			{/each}
			{#if c.price}
				<div>
					<dt class="text-sm text-muted">Estimated cost</dt>
					<dd class="text-2xl font-semibold tabular-nums">{cost(c.price.total)}</dd>
				</div>
			{/if}
		</dl>
		{#if c.price?.unpriced.length}
			<p class="mt-2 text-sm text-warning-700">
				No price set for {c.price.unpriced.join(', ')}. The estimate leaves those hours out.
			</p>
		{/if}
		<!-- Focusable so keyboard users can scroll a long table (WCAG 2.1.1). -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			class="mt-4 max-h-96 overflow-y-auto"
			tabindex="0"
			role="region"
			aria-label="Machine hours by day"
		>
			<table class="w-full text-sm">
				<thead class="sticky top-0 bg-surface text-xs text-muted">
					<tr>
						<th scope="col" class="py-1.5 pr-3 text-left font-medium">Day (UTC)</th>
						<th scope="col" class="py-1.5 text-left font-medium">Hours</th>
						{#each c.sizes as s (s)}
							<th scope="col" class="py-1.5 pl-3 text-right font-medium capitalize">{s}</th>
						{/each}
						{#if c.price}
							<th scope="col" class="py-1.5 pl-3 text-right font-medium">Estimate</th>
						{/if}
					</tr>
				</thead>
				<tbody>
					{#each costDays as d (d.day)}
						<tr class="border-t border-line">
							<th scope="row" class="py-1.5 pr-3 text-left font-normal whitespace-nowrap text-fg-2">
								{dayFmt.format(new Date(d.day))}
							</th>
							<td class="w-[40%] py-1.5">
								<span class="flex items-center gap-2">
									<span
										class="h-3 rounded-xs bg-accent-500"
										style="width: {(d.total / costPeak) * 80}%"
										aria-hidden="true"
									></span>
									<span class="tabular-nums">{d.total}</span>
								</span>
							</td>
							{#each c.sizes as s (s)}
								<td class="py-1.5 pl-3 text-right text-fg-2 tabular-nums">{d.hours[s] ?? 0}</td>
							{/each}
							{#if c.price}
								<td class="py-1.5 pl-3 text-right text-fg-2 tabular-nums">{cost(d.cost ?? 0)}</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>

<section
	class="mt-8 rounded-lg border border-danger-200 bg-surface p-5 shadow-xs"
	aria-labelledby="danger-title"
>
	<h2 id="danger-title" class="text-base font-semibold text-danger-700">Danger zone</h2>
	{#if form?.error && !busy}
		<p class="mt-3 flex gap-2 text-sm text-danger-700" role="alert">
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.error}
		</p>
	{/if}
	{#if data.kill.paused}
		<p class="mt-2 text-sm text-fg-2">
			New labs are paused{data.kill.at
				? ` since ${new Date(data.kill.at).toLocaleString('en-GB')}`
				: ''}. Running labs keep running.
		</p>
		<form method="POST" action="?/labs&range={data.range}" class="mt-4" use:enhance={act}>
			<input type="hidden" name="pause" value="false" />
			<button id="resume-labs" class="btn-primary" disabled={busy} aria-busy={busy}>
				{#if busy}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
				Resume labs
			</button>
		</form>
	{:else}
		<div class="mt-2 flex flex-wrap items-center justify-between gap-4">
			<div>
				<p class="text-sm font-medium">Kill switch: stop all new labs</p>
				<p class="mt-1 text-sm text-muted">
					No new lab machines start. Running labs keep running. Idle warm machines are deleted at
					the end of their paid hour.
				</p>
			</div>
			<button id="stop-labs" class="btn-danger" onclick={() => killDlg?.showModal()}>
				Stop all new labs
			</button>
		</div>
	{/if}
</section>

<dialog
	bind:this={killDlg}
	class="m-auto w-full max-w-md rounded-lg bg-surface p-6 shadow-lg backdrop:bg-fg/40"
	aria-labelledby="kill-title"
>
	<form method="POST" action="?/labs&range={data.range}" use:enhance={act}>
		<input type="hidden" name="pause" value="true" />
		<h2 id="kill-title" class="text-lg font-semibold">Stop all new labs?</h2>
		<p class="mt-2 text-sm text-fg-2">
			No new lab machines start until you resume. Type <span class="font-mono">stop labs</span> to confirm.
		</p>
		<label class="mt-4 label" for="confirm">Confirmation</label>
		<input
			id="confirm"
			name="confirm"
			class="field font-mono"
			autocomplete="off"
			bind:value={confirmText}
		/>
		<div class="mt-6 flex justify-end gap-2">
			<button type="button" class="btn-secondary" onclick={() => killDlg?.close()}>Cancel</button>
			<button
				class="btn-danger"
				disabled={busy || confirmText.trim().toLowerCase() !== 'stop labs'}
				aria-busy={busy}
			>
				{#if busy}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
				Stop all new labs
			</button>
		</div>
	</form>
</dialog>
