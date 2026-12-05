<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	// With the policy in place, the connection stops at its edge.
	const end = $derived(step >= 2 ? 366 : 392);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={140} h={120} label="frontend" tone="ns" />
	<Pod x={50} y={55} label="client" />
	<Box x={300} y={20} w={170} h={120} label="backend" tone="ns" />
	<Box x={370} y={45} w={88} h={85} tone="hl" show={step >= 2} />
	<Pod x={394} y={55} label="api" />
	<Arrow x1={92} y1={75} x2={end} y2={75} label="10.42.0.17:8080" />
	<Flow x1={92} y1={75} x2={392} y2={75} dur={2} show={step < 2} />
	<text x={335} y={98} text-anchor="middle" class="d-small d-danger" class:d-off={step < 2}>
		denied
	</text>
	<text x={414} y={158} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		NetworkPolicy
	</text>
	<text x={10} y={165} class="d-small">Pods reach each other by IP across namespaces.</text>

	<Box
		x={10}
		y={185}
		w={460}
		h={90}
		label="Find the IP, then test it"
		tone="card"
		show={step >= 1}
	/>
	<text x={22} y={228} class="d-small d-mono" class:d-off={step < 1}>
		$ kubectl get pod api -n backend -o wide
	</text>
	<text x={22} y={252} class="d-small d-mono" class:d-off={step < 1}>
		$ kubectl exec -n frontend client -- nc -z -w 2 10.42.0.17 8080
	</text>
</svg>
