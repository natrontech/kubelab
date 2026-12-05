<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Flow from '../parts/Flow.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={115} w={140} h={60} label="Service web" sub="endpoints: web-1" tone="hl" />
	<Pod x={290} y={45} label="web-1" />
	<text x={345} y={62} class="d-label d-ok">Ready</text>
	<text x={345} y={80} class="d-small">probe passes</text>
	<Arrow x1={150} y1={135} x2={288} y2={65} />
	<Flow x1={150} y1={135} x2={288} y2={65} dur={1.6} />
	<Pod x={290} y={195} label="web-2" tone="old" show={step >= 1} />
	<text x={345} y={212} class="d-label d-danger" class:d-off={step < 1}>Not ready</text>
	<text x={345} y={230} class="d-small" class:d-off={step < 1}>probe fails</text>
	<line x1={150} y1={165} x2={288} y2={215} class="d-arrow dashed" class:d-off={step < 1} />
	<text x={200} y={212} text-anchor="middle" class="d-small" class:d-off={step < 1}>
		no traffic
	</text>
	<text x={10} y={275} class="d-small">The kubelet probes TCP port 80 of each pod.</text>
</svg>
