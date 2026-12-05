<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={190} h={260} label="Control plane" tone="plane" />
	<Box x={25} y={50} w={160} h={40} label="API server" tone="hl" />
	<Box x={25} y={100} w={160} h={40} label="Scheduler" tone="card" />
	<Box x={25} y={150} w={160} h={40} label="Controllers" tone="card" />
	<Box x={25} y={200} w={160} h={40} label="etcd" tone="card" />
	<text x={105} y={266} text-anchor="middle" class="d-small">decides and stores state</text>
	{#each [20, 155] as y, i (y)}
		<Box x={240} {y} w={230} h={125} label="Node {i + 1}" show={step >= 1} />
		<Box x={252} y={y + 34} w={80} h={30} label="kubelet" tone="card" show={step >= 1} />
		<Pod x={350} y={y + 30} label="pod" show={step >= 2} />
		<Pod x={410} y={y + 30} label="pod" show={step >= 2} />
	{/each}
	<Arrow x1={185} y1={70} x2={252} y2={69} show={step >= 1} />
	<Arrow x1={185} y1={70} x2={252} y2={204} show={step >= 1} />
	<Flow x1={185} y1={70} x2={252} y2={69} show={step >= 1} />
	<Flow x1={185} y1={70} x2={252} y2={204} delay={1} show={step >= 1} />
</svg>
