<script lang="ts">
	// A pod: a rounded square with a cube, its name below.
	let {
		x,
		y,
		label = '',
		tone = '',
		show = true,
		size = 40
	}: {
		x: number;
		y: number;
		label?: string;
		tone?: '' | 'new' | 'old' | 'bad' | 'hl';
		show?: boolean;
		size?: number;
	} = $props();
	const c = $derived(size / 2);
</script>

<g class:d-off={!show} transform="translate({x} {y})">
	<rect width={size} height={size} rx={size / 5} class="d-pod {tone}" />
	<path
		d="M{c} {c - 9} l8 4.5 v9 l-8 4.5 l-8 -4.5 v-9 z M{c - 8} {c - 4.5} l8 4.5 l8 -4.5 M{c} {c} v9"
		class="d-cube {tone}"
	/>
	{#if label}<text x={c} y={size + 14} text-anchor="middle" class="d-small">{label}</text>{/if}
</g>
