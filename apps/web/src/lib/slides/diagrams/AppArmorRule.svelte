<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box
		x={10}
		y={20}
		w={190}
		h={60}
		label="Profile read-only"
		sub="a file on the node"
		tone="card"
	/>
	<Box x={10} y={195} w={460} h={85} label="kernel of the node" tone="plane" />
	<Arrow x1={160} y1={80} x2={160} y2={223} show={step >= 1} />
	<text x={170} y={140} class="d-small" class:d-off={step < 1}>1. load</text>
	<Box x={30} y={225} w={150} h={40} label="rule: read-only" tone="hl" show={step >= 1} />

	<Box
		x={260}
		y={20}
		w={210}
		h={60}
		label="Pod"
		sub={step >= 1 ? '2. asks for read-only by name' : 'no rule yet'}
		tone="card"
	/>
	<Arrow x1={310} y1={80} x2={310} y2={193} show={step >= 2} />
	<text x={302} y={140} text-anchor="end" class="d-small d-ok" class:d-off={step < 2}>
		read a file
	</text>
	<Arrow x1={400} y1={80} x2={400} y2={150} show={step >= 2} />
	<text x={400} y={170} text-anchor="middle" class="d-small d-danger" class:d-off={step < 2}>
		write a file: denied
	</text>
</svg>
