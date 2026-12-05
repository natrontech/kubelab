<script lang="ts">
	// A labelled rectangle: a node, the control plane, a namespace, a card.
	let {
		x,
		y,
		w,
		h,
		label = '',
		sub = '',
		tone = 'node',
		show = true,
		mono = false
	}: {
		x: number;
		y: number;
		w: number;
		h: number;
		label?: string;
		sub?: string;
		tone?: 'node' | 'plane' | 'ns' | 'card' | 'hl' | 'bad' | 'new';
		show?: boolean;
		mono?: boolean;
	} = $props();
</script>

<g class:d-off={!show}>
	<rect {x} {y} width={w} height={h} rx="8" class="d-box {tone}" />
	{#if label}<text x={x + 10} y={y + 19} class="d-label" class:d-mono={mono}>{label}</text>{/if}
	{#if sub}<text x={x + 10} y={y + 35} class="d-small" class:d-mono={mono}>{sub}</text>{/if}
</g>
