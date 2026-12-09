<script lang="ts">
	import Arrow from '../parts/Arrow.svelte';
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	const caption = $derived(
		step >= 2
			? 'pay runs. batch-3 waits for a free place.'
			: step >= 1
				? 'pay has the higher number, so batch-3 has to go.'
				: 'The node is full, and pay wants in.'
	);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box x={10} y={10} w={210} h={48} label="PriorityClass important" sub="value: 1000" tone="hl" />

	<Box x={10} y={85} w={270} h={130} label="node, full" />
	<Pod x={30} y={115} label="batch-1" />
	<text x={50} y={192} text-anchor="middle" class="d-small">priority 0</text>
	<Pod x={115} y={115} label="batch-2" />
	<text x={135} y={192} text-anchor="middle" class="d-small">priority 0</text>
	<Pod x={200} y={115} label="batch-3" tone={step >= 1 ? 'bad' : ''} show={step < 2} />
	<text x={220} y={192} text-anchor="middle" class="d-small" class:d-off={step >= 2}>
		priority 0
	</text>
	<Pod x={200} y={115} label="pay" tone="new" show={step >= 2} />
	<text x={220} y={192} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		priority 1000
	</text>

	<Box x={320} y={85} w={150} h={130} label="waiting" tone="ns" />
	<Pod x={375} y={115} label="pay" tone="hl" show={step < 2} />
	<text x={395} y={192} text-anchor="middle" class="d-small" class:d-off={step >= 2}>
		priority 1000
	</text>
	<Pod x={375} y={115} label="batch-3" tone="old" show={step >= 2} />
	<text x={395} y={192} text-anchor="middle" class="d-small" class:d-off={step < 2}>
		priority 0
	</text>
	<Arrow x1={372} y1={135} x2={243} y2={135} show={step === 1} />

	<text x={240} y={255} text-anchor="middle">{caption}</text>
</svg>
