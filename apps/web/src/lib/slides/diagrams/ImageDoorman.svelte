<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={45} w={135} h={55} label="new pod" sub="our.registry/web" tone="card" />
	<Arrow x1={145} y1={72} x2={188} y2={72} />
	<Box
		x={10}
		y={135}
		w={135}
		h={55}
		label="new pod"
		sub="somewhere.else/tool"
		tone="bad"
		show={step >= 1}
	/>
	<Arrow x1={145} y1={162} x2={188} y2={162} show={step >= 1} />
	<text x={77} y={210} text-anchor="middle" class="d-small d-danger" class:d-off={step < 1}>
		refused
	</text>

	<Box x={190} y={15} w={140} h={260} label="API server" tone="plane" />
	<Box x={202} y={50} w={116} h={75} label="policy" tone="hl" />
	<text x={212} y={92} class="d-small">images from</text>
	<text x={212} y={108} class="d-small">our.registry only</text>
	<Box x={202} y={185} w={116} h={75} label="binding" tone="hl" show={step >= 2} />
	<text x={212} y={227} class="d-small" class:d-off={step < 2}>where: team shop</text>
	<text x={212} y={243} class="d-small" class:d-off={step < 2}>if not: refuse</text>

	<Arrow x1={330} y1={72} x2={373} y2={72} />
	<Box x={375} y={15} w={95} h={260} label="team shop" tone="ns" />
	<Pod x={402} y={52} label="web" tone="new" />
</svg>
