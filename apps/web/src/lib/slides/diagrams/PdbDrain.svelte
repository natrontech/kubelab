<script lang="ts">
	import Box from '../parts/Box.svelte';
	import Pod from '../parts/Pod.svelte';
	let { step }: { step: number } = $props();
	// Two of three pods must stay. The drain moves the two pods of node-1 in turn.
	const caption = $derived(
		step >= 2
			? 'The replacement is ready, so web-2 may leave too.'
			: step >= 1
				? 'web-1 leaves. web-2 waits for the replacement.'
				: 'Three pods run. Two must stay at any time.'
	);
</script>

<svg viewBox="0 0 480 300" class="diagram" aria-hidden="true">
	<Box
		x={10}
		y={10}
		w={240}
		h={48}
		label="PodDisruptionBudget web"
		sub="minAvailable: 2"
		tone="hl"
	/>
	<text x={290} y={28} class="d-small">Pods that may leave now</text>
	<text x={290} y={54} class="d-big" class:d-danger={step === 1}>{step === 1 ? 0 : 1}</text>

	<Box x={10} y={85} w={220} h={140} label="node-1" mono />
	<text x={218} y={104} text-anchor="end" class="d-small" class:d-off={step < 1}>
		{step >= 2 ? 'drained: empty' : 'draining'}
	</text>
	<Pod x={40} y={130} label="web-1" show={step < 1} />
	<Pod x={130} y={130} label="web-2" tone={step >= 1 ? 'hl' : ''} show={step < 2} />

	<Box x={250} y={85} w={220} h={140} label="node-2" mono />
	<Pod x={270} y={130} label="web-3" />
	<Pod x={340} y={130} label="web-4" tone="new" show={step >= 1} />
	<Pod x={410} y={130} label="web-5" tone="new" show={step >= 2} />

	<text x={240} y={262} text-anchor="middle">{caption}</text>
</svg>
