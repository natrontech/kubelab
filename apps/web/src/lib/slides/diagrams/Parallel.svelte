<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={20} y={20} w={200} h={80} label="Job resize" tone="hl" mono />
	<text x={30} y={66} class="d-small d-mono">completions: 6</text>
	<text x={30} y={84} class="d-small d-mono">parallelism: 2</text>
	<text x={350} y={58} text-anchor="middle" class="d-big" class:d-ok={step >= 3}>
		{Math.min(step, 3) * 2}/6
	</text>
	<text x={350} y={80} text-anchor="middle" class="d-small">pods succeeded</text>
	<text x={350} y={102} text-anchor="middle" class="d-label d-ok" class:d-off={step < 3}>
		Job Complete
	</text>
	{#each [0, 1, 2] as round (round)}
		{#each [125, 190] as y (y)}
			<Pod
				x={90 + round * 130}
				{y}
				label={step > round ? 'done' : 'running'}
				tone={step > round ? 'new' : ''}
				show={step >= round}
			/>
		{/each}
	{/each}
	<Arrow x1={50} y1={275} x2={440} y2={275} label="time" />
</svg>
