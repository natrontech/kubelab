<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={5} y={115} w={90} h={60} label="Browser" tone="card" />
	<Box x={140} y={100} w={120} h={90} label="Ingress" sub="controller" tone="hl" />
	<Box x={130} y={210} w={175} h={70} label="Rules" tone="card" show={step >= 1} />
	<text x={142} y={250} class="d-small d-mono" class:d-off={step < 1} xml:space="preserve">
		shop.example/ → web
	</text>
	<text x={142} y={266} class="d-small d-mono" class:d-off={step < 1} xml:space="preserve">
		shop.example/api → api
	</text>
	<Box x={315} y={45} w={80} h={50} label="web" sub="Service" tone="plane" show={step >= 2} />
	<Box x={315} y={195} w={80} h={50} label="api" sub="Service" tone="plane" show={step >= 2} />
	<Pod x={425} y={50} show={step >= 2} />
	<Pod x={425} y={200} show={step >= 2} />
	<Arrow x1={95} y1={145} x2={140} y2={145} />
	<Flow x1={95} y1={145} x2={140} y2={145} dur={1} />
	<Arrow x1={260} y1={125} x2={315} y2={75} show={step >= 2} />
	<Arrow x1={260} y1={165} x2={315} y2={220} show={step >= 2} />
	<Flow x1={260} y1={125} x2={315} y2={75} delay={1} dur={1} show={step >= 2} />
	<Arrow x1={395} y1={70} x2={423} y2={70} show={step >= 2} />
	<Arrow x1={395} y1={220} x2={423} y2={220} show={step >= 2} />
</svg>
