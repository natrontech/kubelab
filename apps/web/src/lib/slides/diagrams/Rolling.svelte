<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<text x={20} y={40} class="d-label">ReplicaSet v1, nginx:1.28</text>
	{#each [0, 1, 2] as i (i)}
		<Pod x={20 + i * 70} y={55} label="v1" tone="old" show={i < 3 - step} />
	{/each}
	<text x={20} y={175} class="d-label">ReplicaSet v2, nginx:1.29</text>
	{#each [0, 1, 2] as i (i)}
		<Pod x={20 + i * 70} y={190} label="v2" tone="new" show={i < step} />
	{/each}
	<Box
		x={265}
		y={90}
		w={205}
		h={110}
		label="kubectl set image"
		sub="one pod at a time"
		tone="card"
	/>
	<text x={277} y={160} class="d-small d-mono">maxSurge: 1</text>
	<text x={277} y={180} class="d-small d-mono">maxUnavailable: 0</text>
</svg>
