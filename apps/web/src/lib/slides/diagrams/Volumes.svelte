<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={460} h={280} label="Node" />
	<Box x={30} y={45} w={270} h={225} label="Pod" tone="plane" />
	<Box x={45} y={80} w={240} h={85} label="container" tone="card" />
	<text x={57} y={125} class="d-small d-mono" class:d-off={step < 1}>mountPath: /cache</text>
	<text x={57} y={145} class="d-small d-mono" class:d-off={step < 2}>mountPath: /logs</text>
	<Box
		x={45}
		y={200}
		w={150}
		h={55}
		label="emptyDir"
		sub="deleted with the pod"
		tone="new"
		show={step >= 1}
	/>
	<Arrow x1={120} y1={200} x2={120} y2={167} show={step >= 1} />
	<Box
		x={320}
		y={97}
		w={140}
		h={55}
		label="hostPath"
		sub="/var/log on the node"
		tone="card"
		show={step >= 2}
	/>
	<Arrow x1={320} y1={124} x2={287} y2={124} show={step >= 2} />
	<text x={330} y={175} class="d-small" class:d-off={step < 2}>outlives the pod</text>
</svg>
