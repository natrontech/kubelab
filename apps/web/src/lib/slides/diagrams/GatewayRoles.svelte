<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const route = ['parentRefs: edge', 'hostnames: shop.example', 'backendRefs: web'];
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={220} h={58} label="GatewayClass traefik" sub="cluster-wide" tone="plane" />
	<text x={250} y={44} class="d-small">Names the controller, here Traefik.</text>

	<Box x={10} y={100} w={220} h={75} label="Gateway edge" tone="hl" show={step >= 1} />
	<text x={22} y={142} class="d-small d-mono" class:d-off={step < 1}>
		gatewayClassName: traefik
	</text>
	<text x={22} y={160} class="d-small d-mono" class:d-off={step < 1}>protocol: HTTP</text>
	<text x={250} y={142} class="d-small" class:d-off={step < 1}>
		Opens a listener: protocol and port.
	</text>
	<Arrow x1={120} y1={100} x2={120} y2={70} dashed show={step >= 1} />

	<Box x={10} y={205} w={220} h={85} label="HTTPRoute shop" tone="card" show={step >= 2} />
	{#each route as line, i (line)}
		<text x={22} y={244 + i * 16} class="d-small d-mono" class:d-off={step < 2}>{line}</text>
	{/each}
	<Arrow x1={120} y1={205} x2={120} y2={177} dashed show={step >= 2} />
	<Box x={290} y={222} w={80} h={50} label="web" sub="Service" tone="plane" show={step >= 2} />
	<Pod x={420} y={227} show={step >= 2} />
	<Arrow x1={230} y1={247} x2={288} y2={247} show={step >= 2} />
	<Arrow x1={370} y1={247} x2={418} y2={247} show={step >= 2} />
	<Flow x1={230} y1={247} x2={288} y2={247} dur={1} show={step >= 2} />
	<Flow x1={370} y1={247} x2={418} y2={247} dur={1} delay={1} show={step >= 2} />
</svg>
