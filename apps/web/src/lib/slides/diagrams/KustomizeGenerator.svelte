<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const name = $derived(step >= 2 ? 'web-page-b5t2hm4c7d' : 'web-page-6c8dgk2f9b');
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box
		x={10}
		y={20}
		w={120}
		h={60}
		label="index.html"
		sub={step >= 2 ? 'Now open' : 'Coming soon'}
		tone={step >= 2 ? 'new' : 'card'}
		mono
	/>
	<Arrow x1={130} y1={50} x2={210} y2={50} label="generator" />
	<Box
		x={210}
		y={20}
		w={260}
		h={60}
		label="ConfigMap"
		sub={name}
		tone={step >= 2 ? 'new' : 'card'}
		mono
	/>
	<Box
		x={210}
		y={120}
		w={260}
		h={60}
		label="Deployment web"
		sub="configMap: {name}"
		tone="plane"
		mono
		show={step >= 1}
	/>
	<Arrow x1={340} y1={120} x2={340} y2={82} show={step >= 1} />
	{#each ['Kustomize writes', 'the hashed name', 'into the Deployment.'] as l, i (l)}
		<text x={20} y={140 + i * 16} class="d-small" class:d-off={step < 1}>{l}</text>
	{/each}
	{#each [0, 1, 2] as i (i)}
		<Pod x={250 + i * 70} y={210} tone={step >= 2 ? 'new' : ''} show={step >= 1} />
	{/each}
	{#each ['New content, new name:', 'the pod template changes', 'and new pods roll out.'] as l, i (l)}
		<text x={20} y={225 + i * 16} class="d-small" class:d-off={step < 2}>{l}</text>
	{/each}
</svg>
