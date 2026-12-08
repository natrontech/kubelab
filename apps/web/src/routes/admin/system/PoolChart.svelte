<script lang="ts">
	import type { Point } from '#lib/server/scaling.ts';

	let { size, points, now }: { size: string; points: Point[]; now: number } = $props();

	const W = 600;
	const H = 120;
	const DAY = 864e5;
	const start = $derived(now - DAY);
	const max = $derived(Math.max(1, ...points.flatMap((p) => [p.idle, p.busy, p.target])));
	const x = (t: number) => Math.max(0, ((t - start) / DAY) * W);
	const y = (v: number) => H - 2 - (v / max) * (H - 4);
	// The pool changes in steps: hold each value until the next row.
	function step(key: 'idle' | 'busy' | 'target') {
		if (!points.length) return '';
		let d = `M${x(points[0].at)},${y(points[0][key])}`;
		for (const p of points.slice(1)) d += `H${x(p.at)}V${y(p[key])}`;
		return `${d}H${W}`;
	}
	// Blue and orange pass the color-vision checks and 3:1 on the card, light and dark.
	const series = [
		{ key: 'idle', label: 'Idle', color: 'var(--color-accent-500)', dash: '' },
		{ key: 'busy', label: 'In use', color: 'var(--color-chart-2)', dash: '' },
		{ key: 'target', label: 'Target', color: 'var(--color-muted)', dash: '5 4' }
	] as const;
	const hhmm = (t: number) =>
		new Date(t).toLocaleTimeString('en-GB', {
			timeZone: 'UTC',
			hour: '2-digit',
			minute: '2-digit'
		});
	const top = (k: 'idle' | 'busy' | 'target') => Math.max(0, ...points.map((p) => p[k]));
	const summary = $derived(
		points.length
			? `Last 24 hours of the ${size} pool: up to ${top('idle')} idle, up to ${top('busy')} in use, target up to ${top('target')}.`
			: `No samples of the ${size} pool in the last 24 hours.`
	);
	// Last sample per hour, for the table view.
	const hourly = $derived([
		...new Map(points.map((p) => [Math.floor(p.at / 36e5), p] as const)).values()
	]);

	let hover = $state<Point | null>(null);
	function move(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect();
		const t = start + ((e.clientX - r.left) / r.width) * DAY;
		hover = points.findLast((p) => p.at <= t) ?? null;
	}
</script>

<div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
	{#each series as s (s.key)}
		<span class="flex items-center gap-1.5">
			<svg class="h-2 w-5" aria-hidden="true">
				<line
					x1="0"
					y1="4"
					x2="20"
					y2="4"
					stroke={s.color}
					stroke-width="2"
					stroke-dasharray={s.dash}
				/>
			</svg>
			{s.label}
		</span>
	{/each}
	<span class="ml-auto text-fg-2 tabular-nums" aria-hidden="true">
		{#if hover}{hhmm(hover.at)}: {hover.idle} idle, {hover.busy} in use, target {hover.target}{/if}
	</span>
</div>
<div class="mt-1 flex gap-2">
	<!-- Text half a line taller than the plot on each side: each label centers on its line. -->
	<div
		class="-my-1.5 flex h-31 flex-col justify-between text-right text-xs leading-none text-muted tabular-nums"
		aria-hidden="true"
	>
		<span>{max}</span><span>0</span>
	</div>
	<div class="min-w-0 flex-1">
		<svg
			viewBox="0 0 {W} {H}"
			preserveAspectRatio="none"
			class="h-28 w-full border-b border-line"
			role="img"
			aria-label={summary}
			onpointermove={move}
			onpointerleave={() => (hover = null)}
		>
			{#each series as s (s.key)}
				<path
					d={step(s.key)}
					fill="none"
					stroke={s.color}
					stroke-width="2"
					stroke-dasharray={s.dash}
					stroke-linejoin="round"
					vector-effect="non-scaling-stroke"
				/>
			{/each}
			{#if hover}
				<line
					x1={x(hover.at)}
					x2={x(hover.at)}
					y1="0"
					y2={H}
					stroke="var(--color-line-strong)"
					vector-effect="non-scaling-stroke"
				/>
			{/if}
		</svg>
		<div class="flex justify-between text-xs text-muted tabular-nums" aria-hidden="true">
			<span>{hhmm(start)}</span><span>{hhmm(start + DAY / 2)}</span><span>now</span>
		</div>
	</div>
</div>
{#if hourly.length}
	<details class="mt-2 text-sm">
		<summary class="cursor-pointer text-muted">Show the timeline as a table</summary>
		<table class="mt-2 text-sm tabular-nums">
			<thead class="text-left text-xs text-muted">
				<tr>
					<th class="pr-6 font-medium">Hour (UTC)</th><th class="pr-6 font-medium">Idle</th><th
						class="pr-6 font-medium"
					>
						In use
					</th><th class="font-medium">Target</th>
				</tr>
			</thead>
			<tbody>
				{#each hourly as p (p.at)}
					<tr>
						<td class="pr-6">{hhmm(p.at)}</td><td class="pr-6">{p.idle}</td><td class="pr-6">
							{p.busy}
						</td><td>{p.target}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</details>
{/if}
