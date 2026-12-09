<script lang="ts">
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { CircleAlert, Loader, Server } from '@lucide/svelte';
	import AttentionStrip from '#lib/components/admin/AttentionStrip.svelte';
	import Chart from '#lib/components/admin/Chart.svelte';
	import EmptyState from '#lib/components/admin/EmptyState.svelte';
	import PageHeader from '#lib/components/admin/PageHeader.svelte';
	import Section from '#lib/components/admin/Section.svelte';
	import StatCard from '#lib/components/admin/StatCard.svelte';
	import Table from '#lib/components/admin/Table.svelte';

	let { data, form } = $props();

	const p = $derived(data.pulse);
	const week = 'the 7 days before';
	const groups = $derived([
		{
			title: 'Right now',
			cards: [
				{
					label: 'Labs running',
					value: p.running,
					href: '/admin/fleet',
					note:
						p.machines > data.cap
							? `${p.machines} VMs, ${p.machines - data.cap} over the cap of ${data.cap}`
							: `${p.machines} VMs, cap ${data.cap}`,
					meter: Math.round((p.machines / data.cap) * 100)
				},
				{
					label: 'Open support',
					value: p.support,
					href: '/admin/support',
					// The strip above says when support waits; the card stays neutral.
					note: p.escalated ? `${p.escalated} escalated` : 'None escalated'
				},
				{
					label: 'Live workshops',
					value: p.liveWorkshops,
					href: '/admin/workshops',
					note: `${p.nextWorkshops} more in the next 7 days`
				},
				{
					label: 'Failed lab starts, 24 h',
					value: p.failed24,
					href: '/admin/fleet',
					note: !p.failed24
						? 'All labs started'
						: p.failedCurrent
							? 'Check the fleet'
							: 'Labs have started since'
				}
			]
		},
		{
			title: 'Growth',
			cards: [
				{
					label: 'Sign-ups today',
					value: p.signupsToday,
					href: '/admin/users',
					note: 'Since midnight UTC'
				},
				{
					label: 'Sign-ups, 7 days',
					value: p.signups7,
					href: '/admin/users',
					delta: { value: p.signups7 - p.signupsPrev7, against: week }
				},
				{
					label: 'Active learners, 7 days',
					value: p.active7,
					href: '/admin/insights',
					delta: { value: p.active7 - p.activePrev7, against: week }
				},
				{
					label: 'Paying customers',
					value: p.paying,
					href: '/admin/finance',
					note: 'People and teams with a live plan'
				}
			]
		}
	]);

	type Day = (typeof data.days)[number];
	const series = (f: (d: Day) => number | null) =>
		data.days.map((d) => ({ date: d.day, value: f(d) }));
	const one = (v: number) => (Math.round(v * 10) / 10).toLocaleString('en-US');
	const int = (v: number) => Math.round(v).toLocaleString('en-US');
	// One unit per chart: minutes only once a day's median passes 5 minutes.
	const slow = $derived(data.days.some((d) => (d.ready ?? 0) > 300));
	const charts = $derived([
		{ label: 'Lab starts', points: series((d) => d.starts) },
		{
			label: 'Start success rate',
			kind: 'line' as const,
			format: (v: number) => `${Math.round(v)}%`,
			points: series((d) => (d.starts ? ((d.starts - d.failed) / d.starts) * 100 : null))
		},
		{
			label: 'Median time to ready',
			kind: 'line' as const,
			format: (v: number) => (slow ? `${one(v / 60)} min` : `${Math.round(v)} s`),
			points: series((d) => d.ready)
		},
		{ label: 'Lab hours', format: (v: number) => `${int(v)} h`, points: series((d) => d.hours) },
		// A learner active on two days counts twice in a sum: show the average.
		{ label: 'Active learners', total: false, format: int, points: series((d) => d.active) },
		{ label: 'Sign-ups', points: series((d) => d.signups) },
		{ label: 'First passing check', points: series((d) => d.firstPass) },
		{
			label: 'Warm VMs, average',
			kind: 'line' as const,
			format: one,
			points: series((d) => d.warm)
		},
		{ label: 'New error groups', points: series((d) => d.errors) }
	]);

	/** Phones show the first three charts until asked for the rest. */
	let more = $state(false);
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

<PageHeader title="Overview" />

<AttentionStrip attention={data.attention} />

{#each groups as g, i (g.title)}
	<section class="mt-6" aria-labelledby="pulse-{i}">
		<h2 id="pulse-{i}" class="text-sm font-medium text-muted">{g.title}</h2>
		<ul class="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-4">
			{#each g.cards as k (k.label)}
				<li><StatCard {...k} /></li>
			{/each}
		</ul>
	</section>
{/each}

<section class="mt-8" aria-labelledby="trends-title">
	<h2 id="trends-title" class="text-sm font-medium text-muted">Last 30 days, by UTC day</h2>
	<ul class="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
		{#each charts as ch, i (ch.label)}
			<li class="min-w-0 card p-4 {i >= 3 && !more ? 'max-sm:hidden' : ''}"><Chart {...ch} /></li>
		{/each}
	</ul>
	{#if !more}
		<button
			type="button"
			class="mt-3 text-sm font-medium text-accent-600 hover:underline sm:hidden"
			onclick={() => (more = true)}
		>
			Show {charts.length - 3} more charts
		</button>
	{/if}
</section>

<div class="mt-6">
	<Section title="Fleet">
		{#snippet actions()}
			<a href="/admin/fleet" class="text-sm font-medium text-accent-600 hover:underline">All VMs</a>
		{/snippet}
		{#if data.fleet.length}
			<Table>
				<thead class="text-xs text-muted">
					<tr>
						<th scope="col" class="px-3 py-2 text-left font-medium">Size</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Warm</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Claimed</th>
						<th scope="col" class="px-3 py-2 text-right font-medium max-sm:hidden">Starting</th>
						<th scope="col" class="px-3 py-2 text-right font-medium max-sm:hidden">Deleting</th>
						<th scope="col" class="px-3 py-2 text-right font-medium">Failed, 1 h</th>
					</tr>
				</thead>
				<tbody>
					{#each data.fleet as f (f.size)}
						<tr class="border-t border-line">
							<th scope="row" class="px-3 py-2.5 text-left font-medium capitalize">{f.size}</th>
							<td class="px-3 text-right tabular-nums">{f.warm}</td>
							<td class="px-3 text-right tabular-nums">{f.claimed}</td>
							<td class="px-3 text-right tabular-nums max-sm:hidden">{f.starting}</td>
							<td class="px-3 text-right tabular-nums max-sm:hidden">{f.deleting}</td>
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
			</Table>
		{:else}
			<EmptyState title="No VMs right now" icon={Server}>
				Warm machines appear here when the pool fills.
			</EmptyState>
		{/if}
	</Section>
</div>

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
		<form method="POST" action="?/labs" class="mt-4" use:enhance={act}>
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
	<form method="POST" action="?/labs" use:enhance={act}>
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
