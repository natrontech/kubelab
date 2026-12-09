<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
	const base = [
		['ConfigMap', 'settings'],
		['Secret', 'password'],
		['Claim', 'disk']
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box
		x={60}
		y={102}
		w={360}
		h={104}
		label="NetworkPolicy: only web may connect"
		tone="hl"
		show={step >= 3}
	/>
	{#each base as [label, sub], i (label)}
		<Box x={30 + i * 145} y={235} w={130} h={50} {label} {sub} tone="card" />
		<Arrow x1={95 + i * 145} y1={235} x2={130 + i * 110} y2={197} show={step >= 1} />
	{/each}
	<Box
		x={90}
		y={135}
		w={300}
		h={60}
		label="Database"
		sub="Deployment, and a Service named db"
		tone="plane"
		show={step >= 1}
	/>
	<Box
		x={140}
		y={15}
		w={200}
		h={55}
		label="Web app"
		sub="calls db on port 5432"
		tone="plane"
		show={step >= 2}
	/>
	<Arrow x1={326} y1={70} x2={326} y2={133} show={step >= 2} />
	<Flow x1={326} y1={70} x2={326} y2={133} dur={1.5} show={step >= 2} />
</svg>
