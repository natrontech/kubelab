<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={160} y={15} w={160} h={55} label="Deployment" sub="web" tone="hl" />
	<Arrow x1={240} y1={70} x2={240} y2={108} show={step >= 1} />
	<Box
		x={150}
		y={110}
		w={180}
		h={55}
		label="ReplicaSet"
		sub="web-7d9c"
		tone="plane"
		show={step >= 1}
	/>
	{#each ['x2k', 'p8q', 'm4t'] as id, i (id)}
		<Arrow x1={240} y1={165} x2={135 + i * 90} y2={208} show={step >= 2} />
		<Pod x={115 + i * 90} y={210} label="web-7d9c-{id}" show={step >= 2} />
	{/each}
</svg>
