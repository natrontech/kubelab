<script lang="ts">
	// A straight arrow with an optional label above its middle.
	let {
		x1,
		y1,
		x2,
		y2,
		label = '',
		show = true,
		dashed = false
	}: {
		x1: number;
		y1: number;
		x2: number;
		y2: number;
		label?: string;
		show?: boolean;
		dashed?: boolean;
	} = $props();
	const a = $derived(Math.atan2(y2 - y1, x2 - x1));
	const head = $derived(
		[0.45, -0.45].reduce(
			(p, d) => `${p} ${x2 - 9 * Math.cos(a + d)},${y2 - 9 * Math.sin(a + d)}`,
			`${x2},${y2}`
		)
	);
</script>

<g class:d-off={!show}>
	<line {x1} {y1} {x2} {y2} class="d-arrow" class:dashed />
	<polygon points={head} class="d-arrow-head" />
	{#if label}<text
			x={(x1 + x2) / 2}
			y={(y1 + y2) / 2 - 7}
			text-anchor="middle"
			class="d-small d-mono"
		>
			{label}
		</text>{/if}
</g>
