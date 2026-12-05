<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Pod x={20} y={120} label="client" />
	<text x={40} y={205} text-anchor="middle" class="d-small d-mono">wget web:80</text>
	<Box x={150} y={105} w={120} h={70} label="Service" sub="port: 80" tone="hl" mono />
	<Box x={330} y={85} w={140} h={110} label="Pod" tone="plane" />
	<Box x={345} y={122} w={112} h={55} label="nginx" sub="listens :8080" tone="card" mono />
	<Arrow x1={60} y1={140} x2={150} y2={140} label=":80" />
	<Arrow x1={270} y1={140} x2={345} y2={140} label=":8080" show={step >= 1} />
	<Flow x1={60} y1={140} x2={150} y2={140} dur={1} />
	<Flow x1={270} y1={140} x2={345} y2={140} delay={1} dur={1} show={step >= 1} />
	<text x={240} y={245} text-anchor="middle" class="d-small d-mono" class:d-off={step < 1}>
		targetPort: 8080
	</text>
</svg>
