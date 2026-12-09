<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={140} y={15} w={110} h={235} label="1. Your ID" sub="Who are you?" tone="plane" />
	<Box x={280} y={15} w={110} h={235} label="2. RBAC" sub="May you do this?" tone="plane" />
	<Box x={420} y={15} w={50} h={235} label="API" tone="hl" />

	<text x={10} y={104} class="d-small">mia lists pods</text>
	<Arrow x1={110} y1={100} x2={418} y2={100} />
	<Flow x1={110} y1={100} x2={418} y2={100} dur={2.5} />

	<text x={10} y={164} class="d-small" class:d-off={step < 1}>mia reads Secrets</text>
	<Arrow x1={110} y1={160} x2={278} y2={160} show={step >= 1} />
	<text x={335} y={164} text-anchor="middle" class="d-small d-danger" class:d-off={step < 1}>
		403 Forbidden
	</text>

	<text x={10} y={224} class="d-small" class:d-off={step < 2}>eve, a wrong ID</text>
	<Arrow x1={110} y1={220} x2={138} y2={220} show={step >= 2} />
	<text x={195} y={224} text-anchor="middle" class="d-small d-danger" class:d-off={step < 2}>
		401 Unauthorized
	</text>
	<text x={10} y={282} class="d-small" class:d-off={step < 2}>
		With anonymous access on, a visitor without ID passes gate 1 as system:anonymous.
	</text>
</svg>
