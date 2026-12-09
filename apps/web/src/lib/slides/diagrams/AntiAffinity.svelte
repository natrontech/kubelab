<script lang="ts">
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<text x={10} y={24} class="d-label">required: a must</text>
	<Box x={10} y={35} w={130} h={95} label="node-1" mono />
	<Pod x={55} y={62} label="web-1" />
	<Pod x={200} y={62} label="web-2" tone="bad" show={step >= 1} />
	<Pod x={290} y={62} label="web-3" tone="bad" show={step >= 1} />
	<text x={360} y={82} class="d-small d-danger" class:d-off={step < 1}>Pending: no</text>
	<text x={360} y={98} class="d-small d-danger" class:d-off={step < 1}>second node</text>

	<text x={10} y={174} class="d-label" class:d-off={step < 2}>preferred: a wish</text>
	<Box x={10} y={185} w={270} h={95} label="node-1" mono show={step >= 2} />
	{#each [1, 2, 3] as n (n)}
		<Pod x={-45 + n * 80} y={212} label={`web-${n}`} tone="new" show={step >= 2} />
	{/each}
	<text x={300} y={228} class="d-small" class:d-off={step < 2}>One node: they share it.</text>
	<text x={300} y={246} class="d-small" class:d-off={step < 2}>Three nodes: one on each.</text>
</svg>
