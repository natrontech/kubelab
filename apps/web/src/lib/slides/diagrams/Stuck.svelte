<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={140} h={60} label="API server" sub="checks and stores" tone="card" />
	<Box x={10} y={120} w={140} h={60} label="Scheduler" sub="picks a node" tone="card" />
	<Box x={10} y={220} w={140} h={60} label="kubelet" sub="pulls and starts" tone="card" />
	<Arrow x1={80} y1={80} x2={80} y2={118} />
	<Arrow x1={80} y1={180} x2={80} y2={218} />
	<Arrow x1={150} y1={50} x2={188} y2={50} show={step >= 1} />
	<Box
		x={190}
		y={20}
		w={280}
		h={60}
		label="Forbidden"
		sub="kubectl apply prints the error"
		tone="bad"
		show={step >= 1}
	/>
	<Arrow x1={150} y1={150} x2={188} y2={150} show={step >= 2} />
	<Box
		x={190}
		y={120}
		w={280}
		h={60}
		label="Pending"
		sub="FailedScheduling: Insufficient memory"
		tone="bad"
		show={step >= 2}
	/>
	<Arrow x1={150} y1={250} x2={188} y2={250} show={step >= 3} />
	<Box
		x={190}
		y={220}
		w={280}
		h={60}
		label="ImagePullBackOff"
		sub="Failed to pull image"
		tone="bad"
		show={step >= 3}
	/>
</svg>
