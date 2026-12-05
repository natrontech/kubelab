<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={5} y={10} w={470} h={280} label="Cluster" />
	<Box x={20} y={45} w={140} h={120} label="default" tone="ns" />
	<Pod x={40} y={85} label="web" tone={step >= 1 ? 'hl' : ''} />
	<Box x={170} y={45} w={140} h={120} label="kube-system" tone="ns" />
	<Pod x={190} y={85} label="coredns" />
	<Pod x={250} y={85} label="metrics" />
	<Box x={320} y={45} w={140} h={120} label="shop" tone="ns" />
	<Pod x={340} y={85} label="web" tone={step >= 1 ? 'hl' : ''} />
	<Pod x={400} y={85} label="db" />
	<text x={240} y={215} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		Two pods named web: fine, they live in different namespaces.
	</text>
	<text x={240} y={245} text-anchor="middle" class="d-small d-mono" class:d-off={step < 1}>
		kubectl get pods -n shop
	</text>
</svg>
