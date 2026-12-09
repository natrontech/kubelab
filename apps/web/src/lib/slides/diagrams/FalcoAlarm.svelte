<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const pods = ['cart', 'pay', 'blog'];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={205} label="node" />
	{#each pods as p, i (p)}
		<Pod x={70 + i * 150} y={35} label={p} tone={step >= 1 && p === 'blog' ? 'bad' : ''} />
		<Arrow x1={90 + i * 150} y1={96} x2={190 + i * 50} y2={153} dashed />
	{/each}
	<text x={318} y={52} text-anchor="middle" class="d-small d-danger" class:d-off={step < 1}>
		reads the
	</text>
	<text x={318} y={67} text-anchor="middle" class="d-small d-danger" class:d-off={step < 1}>
		password file
	</text>
	<Box x={150} y={155} w={180} h={48} label="Falco" sub="watches every system call" tone="hl" />

	<Arrow x1={240} y1={203} x2={240} y2={233} show={step >= 2} />
	<Box
		x={90}
		y={235}
		w={300}
		h={50}
		label="Alert: a password file was read"
		sub="container app, pod blog-7d4, namespace shop"
		tone="bad"
		show={step >= 2}
	/>
</svg>
