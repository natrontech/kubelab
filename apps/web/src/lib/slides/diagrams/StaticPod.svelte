<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={20} w={160} h={90} label="Folder on the node" />
	<Box x={25} y={55} w={130} h={38} label="web.yaml" tone="hl" mono />
	<Arrow x1={170} y1={65} x2={228} y2={65} label="read" />
	<Box x={230} y={40} w={100} h={50} label="kubelet" tone="plane" />
	<Arrow x1={330} y1={65} x2={403} y2={65} label="runs" />
	<Pod x={405} y={45} label="web" tone={step >= 2 ? 'new' : ''} />

	<Arrow x1={280} y1={90} x2={280} y2={148} show={step >= 1} />
	<Box
		x={210}
		y={150}
		w={140}
		h={50}
		label="API server"
		sub="mirror: web-node-1"
		tone="plane"
		show={step >= 1}
	/>

	<Box
		x={10}
		y={240}
		w={264}
		h={40}
		label="$ kubectl delete pod web-node-1"
		mono
		tone="card"
		show={step >= 2}
	/>
	<Arrow x1={170} y1={240} x2={232} y2={202} show={step >= 2} />
	<text x={290} y={256} class="d-small" class:d-off={step < 2}> Only the mirror goes, </text>
	<text x={290} y={273} class="d-small" class:d-off={step < 2}> and comes back. web runs on. </text>
</svg>
