<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={30} w={130} h={70} label="job" tone={step >= 1 ? 'ns' : 'plane'} />
	<text x={22} y={82} class="d-small d-mono">-v reports:/srv</text>
	<Box x={175} y={30} w={130} h={70} label="volume reports" tone="hl" />
	<text x={187} y={82} class="d-small d-mono">report.txt</text>
	<Arrow x1={140} y1={65} x2={173} y2={65} />
	<Box x={340} y={30} w={130} h={70} label="viewer" tone="new" show={step >= 1} />
	<text x={352} y={82} class="d-small d-mono" class:d-off={step < 1}>-v reports:/srv</text>
	<Arrow x1={305} y1={65} x2={338} y2={65} show={step >= 1} />
	<text x={75} y={122} text-anchor="middle" class="d-small d-mono" class:d-off={step < 1}>
		podman rm job
	</text>
	<text x={240} y={122} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		keeps report.txt
	</text>
	<text x={405} y={122} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		mounts it again
	</text>

	<Box x={10} y={160} w={460} h={130} label="network demo-net" tone="ns" show={step >= 2} />
	<Box x={30} y={200} w={120} h={50} label="frontend" tone="plane" show={step >= 2} />
	<Box x={330} y={200} w={120} h={50} label="cache" tone="plane" show={step >= 2} />
	<Arrow x1={150} y1={225} x2={328} y2={225} label="cache:6379" show={step >= 2} />
	<Flow x1={150} y1={225} x2={328} y2={225} show={step >= 2} />
	<text x={240} y={275} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		The network's DNS turns the name cache into its IP.
	</text>
</svg>
