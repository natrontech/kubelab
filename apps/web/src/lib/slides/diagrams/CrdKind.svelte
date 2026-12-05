<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
	const builtIn: [string, number, number][] = [
		['Pod', 25, 70],
		['Service', 105, 80],
		['Deployment', 195, 95]
	];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={15} w={290} h={185} label="API server" tone="plane" />
	{#each builtIn as [k, x, w] (k)}
		<Box {x} y={45} {w} h={32} label={k} tone="card" />
	{/each}
	<text x={25} y={97} class="d-small">built in</text>
	<Box
		x={25}
		y={120}
		w={150}
		h={55}
		label="IngressRoute"
		sub="a new kind"
		tone="new"
		show={step >= 1}
	/>
	<Box
		x={320}
		y={120}
		w={150}
		h={55}
		label="CRD"
		sub="ingressroutes.traefik.io"
		tone="card"
		show={step >= 1}
	/>
	<Arrow x1={320} y1={147} x2={177} y2={147} label="adds a kind" show={step >= 1} />
	<text x={20} y={285} class="d-small d-mono" class:d-off={step < 1}>
		kubectl get ingressroutes -A
	</text>
	<Box x={320} y={215} w={150} h={55} label="Traefik" sub="controller" tone="hl" show={step >= 2} />
	<Arrow x1={320} y1={232} x2={178} y2={172} dashed show={step >= 2} />
	<text x={240} y={226} text-anchor="middle" class="d-small d-mono" class:d-off={step < 2}>
		watches
	</text>
</svg>
