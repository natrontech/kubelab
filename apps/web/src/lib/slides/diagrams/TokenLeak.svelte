<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={35} w={220} h={190} label="Container" tone="plane" />
	<text x={22} y={78} class="d-small">never calls the API server</text>
	<Box
		x={30}
		y={95}
		w={180}
		h={50}
		label="token"
		sub="the ServiceAccount's badge"
		tone={step >= 1 ? 'bad' : 'card'}
		show={step < 2}
	/>
	<Box x={30} y={95} w={180} h={50} label="no token" tone="ns" show={step >= 2} />
	<Box
		x={30}
		y={160}
		w={180}
		h={50}
		label="burglar"
		sub={step >= 2 ? 'finds nothing to show' : 'takes the badge'}
		tone="bad"
		show={step >= 1}
	/>

	<Box x={345} y={110} w={125} h={60} label="API server" sub="checks the badge" tone="hl" />
	<Arrow x1={210} y1={185} x2={343} y2={150} show={step >= 1} dashed={step >= 2} />
	<Flow x1={210} y1={185} x2={343} y2={150} dur={1.5} show={step === 1} />
	<text x={407} y={195} text-anchor="middle" class="d-small d-danger" class:d-off={step !== 1}>
		lets the burglar in
	</text>
	<text x={407} y={195} text-anchor="middle" class="d-small d-ok" class:d-off={step < 2}>
		no badge, no entry
	</text>
</svg>
