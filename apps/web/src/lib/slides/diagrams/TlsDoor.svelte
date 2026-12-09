<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={55} w={85} h={60} label="Browser" tone="card" />
	<Arrow x1={95} y1={85} x2={168} y2={85} label={step >= 2 ? 'https' : 'http'} />
	<Flow x1={95} y1={85} x2={168} y2={85} dur={1.5} />
	<text x={131} y={106} text-anchor="middle" class="d-small d-ok" class:d-off={step < 2}>
		sealed
	</text>
	<Box x={170} y={45} w={120} h={80} label="Ingress" sub="controller" tone="hl" />
	<Arrow x1={290} y1={85} x2={343} y2={85} label="http" />
	<Flow x1={290} y1={85} x2={343} y2={85} dur={1.5} delay={0.8} />
	<Box x={345} y={55} w={70} h={60} label="shop" sub="Service" tone="plane" />
	<Arrow x1={415} y1={85} x2={433} y2={85} />
	<Pod x={435} y={65} />

	<Arrow x1={230} y1={190} x2={230} y2={127} show={step >= 1} />
	<Box x={130} y={190} w={200} h={90} label="Secret shop-tls" tone="card" show={step >= 1} />
	<g class:d-off={step < 1}>
		<text x={142} y={230} class="d-small d-mono">type: kubernetes.io/tls</text>
		<text x={142} y={249} class="d-small d-mono">tls.crt, the certificate</text>
		<text x={142} y={268} class="d-small d-mono">tls.key, its key</text>
	</g>
</svg>
