<!--
	A chart per day (or month) in plain SVG: bars for counts, a line for rates and levels.
	The readout above the plot shows the range total (bars) or the average (line); hover,
	focus or a tap switches it to one point. Left and Right move a point, Home and End jump.
	"Show as table" holds the same points. The last point is still running, so its bar is lighter.
-->
<script lang="ts">
	type Point = { date: string; value: number | null };
	let {
		points,
		label,
		kind = 'bar',
		format = (v: number) => v.toLocaleString('en-US'),
		total = kind === 'bar',
		month = false
	}: {
		points: Point[];
		label: string;
		kind?: 'bar' | 'line';
		format?: (v: number) => string;
		/** The readout shows the sum (counts) or the daily average (rates and levels). */
		total?: boolean;
		/** One point per month (date YYYY-MM-01) instead of per day. */
		month?: boolean;
	} = $props();

	const H = 160;
	const TOP = 8;
	const BOTTOM = 20;
	const RIGHT = 40;
	let w = $state(560);
	let at = $state<number | null>(null);

	/** 1, 2, 2.5 or 5 times a power of ten, at least v. At least 2: the half line stays whole. */
	function nice(v: number) {
		if (v <= 2) return 2;
		const p = 10 ** Math.floor(Math.log10(v));
		return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p;
	}
	const known = $derived(
		points.filter((p) => p.value !== null) as { date: string; value: number }[]
	);
	const max = $derived(nice(Math.max(0, ...known.map((p) => p.value))));
	const step = $derived((w - RIGHT) / Math.max(points.length, 1));
	const x = (i: number) => i * step + step / 2;
	const y = (v: number) => TOP + (1 - v / max) * (H - TOP - BOTTOM);
	const bar = $derived(Math.max(2, Math.min(24, step - 2)));

	const day = (d: string, weekday = false) =>
		new Date(`${d}T00:00:00Z`).toLocaleDateString(
			'en-US',
			month
				? { month: 'short', year: 'numeric', timeZone: 'UTC' }
				: {
						weekday: weekday ? 'short' : undefined,
						day: 'numeric',
						month: 'short',
						timeZone: 'UTC'
					}
		);
	const per = $derived(month ? 'month' : 'day');
	const sum = $derived(known.reduce((s, p) => s + p.value, 0));
	const last = $derived(known.at(-1));
	const mean = $derived(known.length ? sum / known.length : null);
	const peak = $derived(known.reduce((m, p) => (p.value > m.value ? p : m), known[0]));
	const headline = $derived(
		at !== null
			? points[at].value === null
				? 'No data'
				: format(points[at].value!)
			: total
				? format(sum)
				: mean !== null
					? format(mean)
					: 'No data'
	);
	const sub = $derived(
		at !== null
			? `${day(points[at].date, true)}${at === points.length - 1 ? ', so far' : ''}`
			: points.length
				? `${total ? 'Total' : 'Daily average'}, ${day(points[0].date)} to ${day(points.at(-1)!.date)}`
				: ''
	);
	const described = $derived(
		points.length && peak
			? `${label} per ${per}, ${day(points[0].date)} to ${day(points.at(-1)!.date)}. ${total ? 'Total' : 'Daily average'} ${format(total ? sum : mean!)}. Peak ${format(peak.value)} on ${day(peak.date)}.`
			: `${label}: no data.`
	);
	/** The line breaks at days without a value. */
	const path = $derived(
		points
			.map((p, i) =>
				p.value === null
					? ''
					: `${i && points[i - 1].value !== null ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`
			)
			.join('')
	);
	const ticks = $derived(
		points.length <= 1 ? [0] : [0, Math.floor((points.length - 1) / 2), points.length - 1]
	);

	function move(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect();
		const i = Math.floor((e.clientX - r.left) / step);
		at = i >= 0 && i < points.length ? i : null;
	}
	function key(e: KeyboardEvent) {
		const n = points.length;
		const i = at ?? n - 1;
		const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key];
		if (to === undefined || !n) return;
		e.preventDefault();
		at = Math.max(0, Math.min(n - 1, to));
	}
</script>

<div>
	<p class="text-sm text-fg-2">{label}</p>
	<p class="mt-1 flex flex-wrap items-baseline gap-x-2" aria-live="polite">
		<span class="text-2xl font-semibold whitespace-nowrap tabular-nums">{headline}</span>
		<span class="text-xs text-muted tabular-nums">{sub}</span>
	</p>
	<!-- A focusable group so the keyboard reads the chart one point at a time. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="mt-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
		bind:clientWidth={w}
		tabindex="0"
		role="group"
		aria-label="{label}. Left and Right arrows read one {per}."
		onkeydown={key}
		onfocus={() => (at ??= points.length - 1)}
		onblur={() => (at = null)}
	>
		<svg
			width={w}
			height={H}
			viewBox="0 0 {w} {H}"
			role="img"
			aria-label={described}
			class="block touch-pan-y overflow-visible"
			onpointermove={move}
			onpointerdown={move}
			onpointerleave={() => (at = null)}
		>
			{#each [0, max / 2, max] as g (g)}
				<line x1="0" x2={w - RIGHT} y1={y(g)} y2={y(g)} class="stroke-line" stroke-width="1" />
				<text x={w - RIGHT + 6} y={y(g)} dy="0.35em" class="fill-muted text-2xs tabular-nums">
					{format(g)}
				</text>
			{/each}
			{#each ticks as i (i)}
				<text
					x={x(i)}
					y={H - 4}
					text-anchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
					class="fill-muted text-2xs"
				>
					{day(points[i].date)}
				</text>
			{/each}
			{#if at !== null}
				<line
					x1={x(at)}
					x2={x(at)}
					y1={TOP}
					y2={H - BOTTOM}
					class="stroke-line-strong"
					stroke-width="1"
				/>
			{/if}
			{#if kind === 'bar'}
				{#each points as p, i (p.date)}
					{#if p.value}
						{@const top = y(p.value)}
						{@const h = Math.max(1, H - BOTTOM - top)}
						{@const r = Math.min(2, h, bar / 2)}
						<path
							d="M{x(i) - bar / 2},{H - BOTTOM}v{-(h - r)}q0,{-r} {r},{-r}h{bar -
								2 * r}q{r},0 {r},{r}v{h - r}z"
							class={i === at
								? 'fill-accent-600'
								: i === points.length - 1
									? 'fill-accent-200'
									: 'fill-accent-500'}
						/>
					{/if}
				{/each}
			{:else}
				<path d={path} fill="none" class="stroke-accent-500" stroke-width="2" />
				{#if at !== null && points[at].value !== null}
					<circle
						cx={x(at)}
						cy={y(points[at].value!)}
						r="4"
						class="fill-accent-600 stroke-surface"
						stroke-width="2"
					/>
				{:else if last}
					<circle cx={x(points.length - 1)} cy={y(last.value)} r="2.5" class="fill-accent-500" />
				{/if}
			{/if}
		</svg>
	</div>
	<details class="mt-2 text-sm">
		<summary class="cursor-pointer text-xs text-muted hover:text-fg">Show as table</summary>
		<div class="mt-2 max-h-64 overflow-y-auto">
			<table class="w-full">
				<caption class="sr-only">{label} per {per}</caption>
				<thead class="text-xs text-muted">
					<tr>
						<th scope="col" class="py-1 text-left font-medium">{month ? 'Month' : 'Day'}</th>
						<th scope="col" class="py-1 text-right font-medium">{label}</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-line">
					{#each points as p (p.date)}
						<tr>
							<th scope="row" class="py-1 text-left font-normal">{day(p.date, true)}</th>
							<td class="py-1 text-right tabular-nums">
								{p.value === null ? '–' : format(p.value)}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</details>
</div>
