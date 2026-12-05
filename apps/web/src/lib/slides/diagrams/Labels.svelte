<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	{#each [['web', 'app=web'], ['db', 'app=db'], ['web', 'app=web'], ['web', 'app=web'], ['db', 'app=db']] as [n, l], i (i)}
		<Pod x={30 + i * 90} y={150} label={n} tone={step >= 1 && l === 'app=web' ? 'hl' : ''} />
		<text x={50 + i * 90} y={225} text-anchor="middle" class="d-small d-mono">{l}</text>
	{/each}
	<Box
		x={140}
		y={30}
		w={200}
		h={50}
		label="selector"
		sub="app=web"
		tone="hl"
		mono
		show={step >= 1}
	/>
	{#each [0, 2, 3] as i (i)}
		<Arrow x1={240} y1={80} x2={50 + i * 90} y2={148} show={step >= 1} />
	{/each}
	<text x={240} y={272} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		Services and Deployments find their pods this way.
	</text>
</svg>
