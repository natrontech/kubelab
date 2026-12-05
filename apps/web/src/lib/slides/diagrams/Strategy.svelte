<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<text x={15} y={18} class="d-small d-mono">spec.strategy.type</text>
	<text x={15} y={48} class="d-label d-mono">RollingUpdate</text>
	<text x={15} y={66} class="d-small">the default</text>
	<Box x={150} y={30} w={180} h={28} label="v1" />
	<Box x={250} y={66} w={215} h={28} label="v2" tone="new" />
	<text x={290} y={114} text-anchor="middle" class="d-small">both run</text>
	<text x={15} y={168} class="d-label d-mono" class:d-off={step < 1}>Recreate</text>
	<text x={15} y={186} class="d-small" class:d-off={step < 1}>old pods stop first</text>
	<Box x={150} y={150} w={130} h={28} label="v1" show={step >= 1} />
	<Box x={330} y={186} w={135} h={28} label="v2" tone="new" show={step >= 1} />
	<text x={305} y={236} text-anchor="middle" class="d-small d-danger" class:d-off={step < 1}>
		downtime
	</text>
	<Arrow x1={150} y1={262} x2={465} y2={262} />
	<text x={465} y={284} text-anchor="end" class="d-small">time</text>
</svg>
