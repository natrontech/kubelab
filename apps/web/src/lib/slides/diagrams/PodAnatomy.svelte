<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={40} y={30} w={400} h={240} label="Pod" sub="IP 10.42.0.7" tone="plane" />
	<Box x={70} y={90} w={150} h={80} label="app" sub="nginx:1.29" tone="card" mono />
	<Box
		x={260}
		y={90}
		w={150}
		h={80}
		label="sidecar"
		sub="ships the logs"
		tone="card"
		show={step >= 1}
	/>
	<Arrow x1={220} y1={130} x2={260} y2={130} show={step >= 1} />
	<text x={240} y={190} text-anchor="middle" class="d-small d-mono" class:d-off={step < 1}>
		localhost
	</text>
	<Box x={70} y={205} w={340} h={45} label="Volume: shared files" tone="new" show={step >= 2} />
</svg>
