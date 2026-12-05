<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box
		x={20}
		y={20}
		w={210}
		h={55}
		label="Deployment web"
		sub={step >= 1 ? 'replicas: 5' : 'replicas: 3'}
		tone="hl"
		mono
	/>
	{#each [0, 1, 2, 3, 4] as i (i)}
		<Pod
			x={30 + i * 88}
			y={140}
			label="web-{i + 1}"
			tone={i > 2 ? 'new' : ''}
			show={i < 3 || step >= 1}
		/>
	{/each}
	<text x={240} y={250} text-anchor="middle" class="d-small d-mono" class:d-off={step < 1}>
		kubectl scale deployment web --replicas=5
	</text>
</svg>
