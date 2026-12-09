<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={165} y={15} w={305} h={260} label="node" />
	<text x={10} y={40} class="d-label">the network</text>

	<Box
		x={185}
		y={50}
		w={265}
		h={55}
		label="6443"
		sub="API server: everyone needs it"
		tone="new"
		mono={false}
	/>
	<Arrow x1={40} y1={77} x2={183} y2={77} />

	<Box
		x={185}
		y={125}
		w={265}
		h={55}
		label="4000"
		sub={step >= 1 ? 'removed, program and service' : 'old remote tool: nobody uses it'}
		tone={step >= 1 ? 'ns' : 'bad'}
	/>
	<Arrow x1={40} y1={152} x2={183} y2={152} show={step < 1} />

	<Box
		x={185}
		y={200}
		w={265}
		h={55}
		label="9100"
		sub="agent: only the node uses it"
		tone={step >= 2 ? 'new' : 'bad'}
	/>
	<Arrow x1={40} y1={227} x2={183} y2={227} show={step < 2} />
	<Arrow x1={40} y1={227} x2={138} y2={227} show={step >= 2} />
	<Box x={140} y={200} w={12} h={55} tone="hl" show={step >= 2} />
	<text x={146} y={274} text-anchor="end" class="d-small" class:d-off={step < 2}>
		firewall: dropped
	</text>
</svg>
