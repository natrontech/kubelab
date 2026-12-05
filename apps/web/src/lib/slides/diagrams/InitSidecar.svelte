<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={230} label="Pod" tone="plane" />
	<text x={25} y={64} class="d-label">init container</text>
	<Box x={160} y={45} w={110} h={28} tone="card" />
	<text x={168} y={64} class="d-small">waits for the db</text>
	<text x={25} y={114} class="d-label" class:d-off={step < 1}>app container</text>
	<Box x={275} y={95} w={185} h={28} tone="new" show={step >= 1} />
	<text x={283} y={114} class="d-small" class:d-off={step < 1}>starts after init succeeds</text>
	<text x={25} y={164} class="d-label" class:d-off={step < 2}>sidecar</text>
	<Box x={275} y={145} w={185} h={28} tone="new" show={step >= 2} />
	<text x={283} y={164} class="d-small" class:d-off={step < 2}>runs next to the app</text>
	<Box x={268} y={88} w={197} h={92} tone="ns" show={step >= 2} />
	<text x={366} y={202} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		app and sidecar share a volume
	</text>
	<Arrow x1={160} y1={262} x2={465} y2={262} />
	<text x={465} y={284} text-anchor="end" class="d-small">time</text>
</svg>
