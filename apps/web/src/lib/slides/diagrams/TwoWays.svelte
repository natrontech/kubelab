<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box
		x={10}
		y={30}
		w={270}
		h={60}
		label="Imperative"
		sub="kubectl run web --image=nginx"
		tone="card"
		mono
	/>
	<Pod x={410} y={110} label="web" />
	<Arrow x1={280} y1={60} x2={405} y2={120} />
	<Box x={10} y={130} w={270} h={150} label="Declarative: web.yaml" tone="card" show={step >= 1} />
	{#each ['kind: Pod', 'metadata:', '  name: web', 'spec:', '  containers: [nginx]'] as l, i (i)}
		<text
			x={24}
			y={172 + i * 19}
			class="d-small d-mono"
			class:d-off={step < 1}
			xml:space="preserve"
		>
			{l}
		</text>
	{/each}
	<Arrow x1={280} y1={205} x2={405} y2={145} label="kubectl apply -f" show={step >= 1} />
	<text x={430} y={205} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		apply changes
	</text>
	<text x={430} y={221} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		only the difference
	</text>
</svg>
