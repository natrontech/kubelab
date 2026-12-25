<script lang="ts">
	import RangeTabs from '#lib/components/admin/RangeTabs.svelte';
	import { MIN_SAMPLE } from '#lib/content-status.ts';
	import { duration, RANGES } from '#lib/insights.ts';

	let { data } = $props();

	const ranges = Object.fromEntries(Object.entries(RANGES).map(([id, n]) => [id, `${n} days`]));
	const pct = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`);
	const dayFmt = new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});
	const timeFmt = new Intl.DateTimeFormat('en-GB', {
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'UTC'
	});

	const steps = $derived(data.funnel);
	const WALLS: Record<string, string> = {
		chapter_end: 'End of the free part',
		course_page: 'Course page with locked modules',
		locked_exercise: 'Locked exercise',
		hours_out: 'Out of lab hours',
		certificate: 'Certificate',
		exam: 'Practice exam'
	};
	// The step that loses the largest share of the step before it, once a few learners got there.
	const drop = $derived.by(() => {
		let worst = -1;
		for (let i = 1; i < steps.length; i++) {
			const r = steps[i].ofPrev;
			if (r !== null && steps[i - 1].n >= 5 && (worst < 0 || r < (steps[worst].ofPrev ?? 1)))
				worst = i;
		}
		return worst;
	});

	const days = $derived(data.days);
	const last = $derived(days.at(-1));
	const avgDau = $derived(
		days.length ? Math.round((days.reduce((s, d) => s + d.dau, 0) / days.length) * 10) / 10 : 0
	);
	const peak = $derived(Math.max(1, ...days.map((d) => d.dau)));
	const quiet = $derived(days.every((d) => !d.mau));
	let hover = $state<number | null>(null);
	const tip = $derived(hover === null ? null : days[hover]);

	const cohorts = $derived(data.cohorts);
	// Accent fill up to 60% keeps the text above 4.5:1 in both themes.
	const heat = (r: number) =>
		`background: color-mix(in oklab, var(--color-accent-600) ${Math.round(r * 60)}%, transparent)`;

	const use = $derived(data.features);
	const lists = $derived([
		{
			id: 'unfinished',
			title: 'Not finished',
			note: 'Share of starters who have not finished it.',
			rows: data.stuck.unfinished,
			value: (r: Row) => pct(r.score),
			detail: (r: Row) => `${r.started - r.completed} of ${r.started}`
		},
		{
			id: 'runs',
			title: 'Check runs per finish',
			note: 'Check runs of its starters for each learner who finished it.',
			rows: data.stuck.runs,
			value: (r: Row) => (r.completed ? String(Math.round(r.score * 10) / 10) : 'No finish'),
			detail: (r: Row) => `${r.runs} runs, ${r.completed} finished`
		},
		{
			id: 'abandoned',
			title: 'Left after a week',
			note: 'Started more than 7 days ago and not finished.',
			rows: data.stuck.abandoned,
			value: (r: Row) => pct(r.score),
			detail: (r: Row) => `${r.stale} of ${r.aged}`
		}
	]);
	type Row = (typeof data.stuck.unfinished)[number];
</script>

<svelte:head><title>Insights · Admin · KubeLab</title></svelte:head>

<div class="flex flex-wrap items-center justify-between gap-4">
	<div>
		<h1 class="text-2xl font-semibold">Insights</h1>
		<p class="mt-1 text-sm text-muted">
			Updated {timeFmt.format(data.at)} UTC, every 5 minutes. Admin accounts are left out.
		</p>
	</div>
	<RangeTabs {ranges} current={data.range} />
</div>

<section class="mt-6 card p-5" aria-labelledby="funnel-title">
	<h2 id="funnel-title" class="text-base font-semibold">Funnel</h2>
	<p class="mt-1 text-sm text-muted">
		Learners who signed up in the range, followed to today. A step counts only learners who reached
		every step before it.
	</p>
	{#if steps[0].n === 0}
		<p class="mt-6 text-sm text-muted">No sign-ups in this range.</p>
	{:else}
		<!-- Focusable so keyboard users can scroll it on a phone (WCAG 2.1.1). -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="mt-4 overflow-x-auto" tabindex="0" role="region" aria-label="Funnel table">
			<table class="w-full text-sm">
				<thead class="text-xs text-muted">
					<tr>
						<th scope="col" class="py-1.5 pr-3 text-left font-medium">Step</th>
						<th scope="col" class="py-1.5 text-left font-medium">Learners</th>
						<th scope="col" class="py-1.5 pl-3 text-right font-medium">Of the step before</th>
						<th scope="col" class="py-1.5 pl-3 text-right font-medium">Of sign-ups</th>
						<th scope="col" class="py-1.5 pl-3 text-right font-medium">Median time to it</th>
					</tr>
				</thead>
				<tbody>
					{#each steps as s, i (s.label)}
						<tr class="border-t border-line">
							<th scope="row" class="py-2 pr-3 text-left font-medium whitespace-nowrap">
								{s.label}
							</th>
							<td class="w-[40%] py-2">
								<span class="flex items-center gap-2">
									<span
										class="hidden h-3 rounded-xs bg-accent-500 sm:block"
										style="width: {(s.ofAll ?? 0) * 80}%"
										aria-hidden="true"
									></span>
									<span class="tabular-nums">{s.n}</span>
								</span>
							</td>
							<td class="py-2 pl-3 text-right whitespace-nowrap tabular-nums">
								{#if i === drop}
									<span
										class="rounded-xs bg-danger-50 px-2 py-0.5 text-xs font-medium text-danger-700"
									>
										Biggest drop
									</span>
								{/if}
								{pct(s.ofPrev)}
							</td>
							<td class="py-2 pl-3 text-right text-fg-2 tabular-nums">{pct(s.ofAll)}</td>
							<td class="py-2 pl-3 text-right text-fg-2 tabular-nums">
								{i ? duration(s.median) : ''}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>

<section class="mt-6 card p-5" aria-labelledby="paywall-title">
	<h2 id="paywall-title" class="text-base font-semibold">Paywall</h2>
	<p class="mt-1 text-sm text-muted">
		Learners who met a wall in the range: {data.paywall.learners}. A view is one learner at one wall
		on one UTC day. Clicks on a plan are the Plausible goal Choose plan.
	</p>
	{#if data.paywall.walls.length === 0}
		<p class="mt-6 text-sm text-muted">No paywall views in this range.</p>
	{:else}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="mt-4 overflow-x-auto" tabindex="0" role="region" aria-label="Paywall table">
			<table class="w-full text-sm">
				<thead class="text-xs text-muted">
					<tr>
						<th scope="col" class="py-1.5 pr-3 text-left font-medium">Wall</th>
						<th scope="col" class="py-1.5 pl-3 text-right font-medium">Views</th>
						<th scope="col" class="py-1.5 pl-3 text-right font-medium">Learners</th>
					</tr>
				</thead>
				<tbody>
					{#each data.paywall.walls as w (w.wall)}
						<tr class="border-t border-line">
							<th scope="row" class="py-2 pr-3 text-left font-medium">
								{WALLS[w.wall] ?? w.wall}
							</th>
							<td class="py-2 pl-3 text-right tabular-nums">{w.views}</td>
							<td class="py-2 pl-3 text-right text-fg-2 tabular-nums">{w.learners}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>

<section class="mt-6 card p-5" aria-labelledby="active-title">
	<h2 id="active-title" class="text-base font-semibold">Active learners</h2>
	<p class="mt-1 text-sm text-muted">
		Learners who started a lab or an exercise, ran a check, took an exam or joined a workshop.
	</p>
	<dl class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
		<div>
			<dt class="text-sm text-muted">Daily, average</dt>
			<dd class="mt-1 text-3xl font-semibold tabular-nums">{avgDau}</dd>
		</div>
		<div>
			<dt class="text-sm text-muted">Weekly, last 7 days</dt>
			<dd class="mt-1 text-3xl font-semibold tabular-nums">{last?.wau ?? 0}</dd>
		</div>
		<div>
			<dt class="text-sm text-muted">Monthly, last 30 days</dt>
			<dd class="mt-1 text-3xl font-semibold tabular-nums">{last?.mau ?? 0}</dd>
		</div>
	</dl>
	{#if quiet}
		<p class="mt-6 text-sm text-muted">No learner was active in this range.</p>
	{:else}
		<div class="relative mt-6" aria-hidden="true">
			<div class="flex items-baseline justify-between text-xs text-muted">
				<span>Daily active learners</span><span class="tabular-nums">max {peak}</span>
			</div>
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="mt-1 flex h-40 items-end gap-0.5 border-b border-line"
				onmouseleave={() => (hover = null)}
			>
				{#each days as d, i (d.day)}
					<div class="flex h-full min-w-0 flex-1 items-end" onmouseenter={() => (hover = i)}>
						<div
							class="w-full rounded-t-xs {hover === i ? 'bg-accent-600' : 'bg-accent-500'}"
							style="height: {(d.dau / peak) * 100}%"
						></div>
					</div>
				{/each}
			</div>
			<div class="mt-1 flex justify-between text-xs text-muted">
				<span>{dayFmt.format(new Date(days[0].day))}</span>
				<span>{dayFmt.format(new Date(days[days.length - 1].day))}</span>
			</div>
			{#if tip && hover !== null}
				<div
					class="pointer-events-none absolute top-0 z-10 rounded-md border border-line bg-surface px-3 py-2 text-xs shadow-md"
					style="left: clamp(0px, calc({((hover + 0.5) / days.length) *
						100}% - 4.5rem), calc(100% - 9rem)); width: 9rem"
				>
					<p class="font-medium">{dayFmt.format(new Date(tip.day))}</p>
					<p class="tabular-nums">Daily {tip.dau}</p>
					<p class="text-muted tabular-nums">Last 7 days {tip.wau}</p>
					<p class="text-muted tabular-nums">Last 30 days {tip.mau}</p>
				</div>
			{/if}
		</div>
		<details class="mt-4">
			<summary class="cursor-pointer text-sm font-medium text-accent-600">Show as a table</summary>
			<!-- Focusable so keyboard users can scroll a long table (WCAG 2.1.1). -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="mt-2 max-h-96 overflow-y-auto"
				tabindex="0"
				role="region"
				aria-label="Active learners by day"
			>
				<table class="w-full text-sm">
					<thead class="sticky top-0 bg-surface text-xs text-muted">
						<tr>
							<th scope="col" class="py-1.5 pr-3 text-left font-medium">Day (UTC)</th>
							<th scope="col" class="py-1.5 pl-3 text-right font-medium">Daily</th>
							<th scope="col" class="py-1.5 pl-3 text-right font-medium">Last 7 days</th>
							<th scope="col" class="py-1.5 pl-3 text-right font-medium">Last 30 days</th>
						</tr>
					</thead>
					<tbody>
						{#each days.toReversed() as d (d.day)}
							<tr class="border-t border-line">
								<th scope="row" class="py-1.5 pr-3 text-left font-normal text-fg-2">
									{dayFmt.format(new Date(d.day))}
								</th>
								<td class="py-1.5 pl-3 text-right tabular-nums">{d.dau}</td>
								<td class="py-1.5 pl-3 text-right text-fg-2 tabular-nums">{d.wau}</td>
								<td class="py-1.5 pl-3 text-right text-fg-2 tabular-nums">{d.mau}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</details>
	{/if}
</section>

<section class="mt-6 card p-5" aria-labelledby="cohort-title">
	<h2 id="cohort-title" class="text-base font-semibold">Retention by sign-up week</h2>
	<p class="mt-1 text-sm text-muted">
		Share of each week's sign-ups active in their first week, second week and so on. The newest cell
		of a row can still grow.
	</p>
	{#if !cohorts.rows.length}
		<p class="mt-6 text-sm text-muted">No sign-ups in this range.</p>
	{:else}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="mt-4 overflow-x-auto" tabindex="0" role="region" aria-label="Retention table">
			<table class="text-sm">
				<thead class="text-xs text-muted">
					<tr>
						<th scope="col" class="py-1.5 pr-3 text-left font-medium whitespace-nowrap">
							Week of
						</th>
						<th scope="col" class="py-1.5 pr-3 text-right font-medium">Sign-ups</th>
						{#each { length: cohorts.width } as _, k (k)}
							<th scope="col" class="px-1 py-1.5 text-center font-medium whitespace-nowrap">
								<span class="sr-only">Week </span>{k + 1}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each cohorts.rows as r (r.week)}
						<tr>
							<th scope="row" class="py-0.5 pr-3 text-left font-normal whitespace-nowrap text-fg-2">
								{dayFmt.format(new Date(r.week))}
							</th>
							<td class="py-0.5 pr-3 text-right tabular-nums">{r.size}</td>
							{#each { length: cohorts.width } as _, k (k)}
								{@const c = r.cells[k]}
								<td class="p-0.5">
									{#if c !== undefined}
										<span
											class="block min-w-12 rounded-xs px-1.5 py-1 text-center tabular-nums"
											style={heat(c)}
										>
											{pct(c)}
										</span>
									{/if}
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>

<section class="mt-6 card p-5" aria-labelledby="use-title">
	<h2 id="use-title" class="text-base font-semibold">Feature use</h2>
	<p class="mt-1 text-sm text-muted">
		In the range, out of {use.active} active learners. For invites, Learners counts the inviters. Certificate
		shares and invite link copies are Plausible goals.
	</p>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="mt-4 overflow-x-auto" tabindex="0" role="region" aria-label="Feature use table">
		<table class="w-full text-sm">
			<thead class="text-xs text-muted">
				<tr>
					<th scope="col" class="py-1.5 pr-3 text-left font-medium">Feature</th>
					<th scope="col" class="py-1.5 pl-3 text-right font-medium">Uses</th>
					<th scope="col" class="py-1.5 pl-3 text-right font-medium">Learners</th>
					<th scope="col" class="py-1.5 pl-3 text-left font-medium">Of active learners</th>
				</tr>
			</thead>
			<tbody>
				{#each use.rows as f (f.key)}
					<tr class="border-t border-line">
						<th scope="row" class="py-2 pr-3 text-left font-medium">{f.label}</th>
						<td class="py-2 pl-3 text-right tabular-nums">{f.uses}</td>
						<td class="py-2 pl-3 text-right text-fg-2 tabular-nums">{f.learners}</td>
						<td class="w-[35%] py-2 pl-3">
							<span class="flex items-center gap-2">
								<span
									class="hidden h-3 rounded-xs bg-accent-500 sm:block"
									style="width: {(f.share ?? 0) * 80}%"
									aria-hidden="true"
								></span>
								<span class="text-fg-2 tabular-nums">{pct(f.share)}</span>
							</span>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<section class="mt-6" aria-labelledby="stuck-title">
	<h2 id="stuck-title" class="text-base font-semibold">Where learners get stuck</h2>
	<p class="mt-1 text-sm text-muted">
		Exercises started in the range, top 10 each. An exercise counts once {MIN_SAMPLE} learners started
		it. Each links to its row in Content.
	</p>
	<div class="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-3">
		{#each lists as l (l.id)}
			<section class="card p-5" aria-labelledby="stuck-{l.id}">
				<h3 id="stuck-{l.id}" class="text-sm font-semibold">{l.title}</h3>
				<p class="mt-1 text-sm text-muted">{l.note}</p>
				{#if l.rows.length}
					<ol class="mt-3 divide-y divide-line text-sm">
						{#each l.rows as r (r.exercise)}
							<li class="flex items-baseline justify-between gap-3 py-2">
								<span class="min-w-0">
									<a
										href="/admin/content#ex-{r.exercise}"
										class="font-medium text-accent-600 hover:underline"
									>
										{r.title}
									</a>
									<span class="block text-xs text-muted">{r.course}</span>
								</span>
								<span class="shrink-0 text-right">
									<span class="block font-semibold tabular-nums">{l.value(r)}</span>
									<span class="block text-xs text-muted tabular-nums">{l.detail(r)}</span>
								</span>
							</li>
						{/each}
					</ol>
				{:else}
					<p class="mt-4 text-sm text-muted">No exercise has enough learners in this range yet.</p>
				{/if}
			</section>
		{/each}
	</div>
</section>
