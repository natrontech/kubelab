<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={30} y={30} w={180} h={55} label="usual pod" tone="plane" />
	<Arrow x1={120} y1={85} x2={120} y2={223} />
	<text x={130} y={160} class="d-small">straight to the kernel</text>

	<Box x={270} y={30} w={180} h={55} label="pod in gVisor" tone="plane" show={step >= 1} />
	<text x={280} y={70} class="d-small d-mono" class:d-off={step < 2}>RuntimeClass gvisor</text>
	<Arrow x1={360} y1={85} x2={360} y2={123} show={step >= 1} />
	<Box
		x={270}
		y={125}
		w={180}
		h={50}
		label="gVisor"
		sub="a small kernel of its own"
		tone="hl"
		show={step >= 1}
	/>
	<Arrow x1={360} y1={175} x2={360} y2={223} show={step >= 1} dashed />

	<Box x={10} y={225} w={460} h={55} label="kernel of the node" sub="shared by all pods" />
</svg>
