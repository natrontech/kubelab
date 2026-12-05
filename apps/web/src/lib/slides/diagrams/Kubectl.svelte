<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={110} w={170} h={80} label="Your terminal" tone="card" />
	<text x={22} y={160} class="d-small d-mono">$ kubectl get pods</text>
	<text x={22} y={215} class="d-small" class:d-off={step < 2}>
		~/.kube/config: which cluster, which user
	</text>
	<Box x={240} y={110} w={130} h={80} label="API server" tone="hl" />
	<text x={252} y={160} class="d-small">checks who you are</text>
	<Box x={400} y={120} w={70} h={60} label="etcd" tone="card" show={step >= 1} />
	<Arrow x1={180} y1={140} x2={240} y2={140} label="HTTPS" />
	<Flow x1={180} y1={140} x2={240} y2={140} />
	<Arrow x1={370} y1={150} x2={400} y2={150} show={step >= 1} />
	<Arrow x1={240} y1={172} x2={180} y2={172} label="JSON" show={step >= 2} />
	<Flow x1={240} y1={172} x2={180} y2={172} delay={1} show={step >= 2} />
</svg>
